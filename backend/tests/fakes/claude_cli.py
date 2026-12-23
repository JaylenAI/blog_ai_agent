#!/usr/bin/env python3
"""가짜 claude CLI. 진짜 CLI 를 부르지 않고 stream-json 을 흉내 낸다.

쓰는 법
  CLAUDE_CODE_PATH=<이 파일> 로 백엔드를 띄운다.
  제어 파일(기본: 이 파일 옆 fake_claude.json, 환경변수 FAKE_CLAUDE_CONTROL 로 변경)을
  고치면 서버를 다시 띄우지 않아도 다음 호출부터 적용된다. 파일이 없으면 전부 ok.

  {"default": {"mode": "ok", "delay": 0.05},
   "stages": {"section": {"mode": "fail", "match": "섹션 3"},
              "validator": {"mode": "hang"}}}

stage : version router librarian outliner section image_plan image_gen figure validator
        oracle rewriter other
mode  : ok         정상 JSON·본문
        fail       stderr 를 쓰고 exit 1
        hang       끝나지 않음(SIGTERM/SIGKILL 까지)
        malformed  result 는 오지만 JSON 이 아님
        truncated  result 이벤트 없이 끊긴 stdout, exit 0
        list       객체 대신 JSON 배열
        empty      result 가 빈 문자열
        is_error   is_error 가 붙은 result, exit 0 (문구는 옵션 text, 기본은 사용 한도)
        few_refs   librarian 만: 참고자료 1개
        big        section 만: 응답을 bytes(기본 50,000,000)만큼 부풀림
옵션  : delay 초 · match 프롬프트에 이 문자열이 있을 때만 mode 적용
        logged_out true  default 만: 로그인하지 않은 CLI 처럼 답한다
        times N  이 stage 에서 처음 N 번만 mode 적용(그 뒤 ok)
        sections 아웃라인 섹션 수(기본 6) · chars 섹션당 글자 수(기본 1300)
        child true  오래 도는 자식 프로세스를 하나 띄운다
        weak validator 만: [2, 3] 처럼 적은 섹션을 rounds 번(기본 1) 고쳐 쓸 때까지 걸린 것으로 본다
        lose rewriter 만: heading · code · image · table · text 를 잃어버린 답을 준다
        filename image_plan 이 돌려줄 파일명 · formats router 가 돌려줄 recommended_format
로그  : 제어 파일과 같은 폴더의 fake_claude.log 에 한 줄씩  시각 pid stage mode start|end
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.realpath(__file__))
CHILD_SLEEP = 987
CONTROL = os.environ.get("FAKE_CLAUDE_CONTROL", os.path.join(HERE, "fake_claude.json"))
LOG = os.path.join(os.path.dirname(CONTROL), "fake_claude.log")
SECTION_MARK = r"\[CURRENT SECTION\]|\n\[SECTION\]\n"
MARKS = [
    ("image_plan", "이미지 기획 에이전트"),
    ("image_gen", "이미지 생성 에이전트"),
    ("figure", "그림 편집 에이전트"),
    ("section", "기술 블로그의 한 섹션을 작성합니다"),
    ("rewriter", "편집 에이전트(Rewriter)"),
    ("oracle", "'오라클' 검증자"),
    ("validator", "품질 검증 에이전트(Validator)"),
    ("outliner", "Outliner 에이전트"),
    ("router", "Router 에이전트"),
    ("librarian", "Librarian"),
]


def control():
    try:
        with open(CONTROL, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def log(stage, mode, what):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(f"{time.time():.3f} {os.getpid()} {stage} {mode} {what}\n")


def save_prompt(stage, prompt, o):
    """제어 파일에 "prompts": true 를 적으면 받은 프롬프트를 prompts/ 에 남긴다."""
    if not o.get("prompts"):
        return
    folder = os.path.join(os.path.dirname(CONTROL), "prompts")
    os.makedirs(folder, exist_ok=True)
    name = f"{stage}-{time.time():.4f}-{os.getpid()}.txt"
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        f.write(prompt)


def used(stage, mode):
    try:
        with open(LOG, encoding="utf-8") as f:
            return sum(1 for ln in f if f" {stage} {mode} start" in ln)
    except OSError:
        return 0


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")


def after(prompt, label):
    m = re.findall(r"^" + re.escape(label) + r":\s*(.+)$", prompt, re.M)
    return m[-1].strip() if m else ""


SENT = ("이 구조는 요청이 들어온 순서대로 처리되며 실패하면 정해진 횟수만큼 다시 시도합니다. "
        "운영 환경에서는 로그와 지표를 함께 확인하는 것이 좋습니다. "
        "설정값은 코드에 적지 않고 환경 변수로 분리하여 관리합니다. ")


REWRITTEN = "편집을 거친 문장입니다."


def rewrite(prompt, o):
    """받은 섹션 끝에 고쳤다는 표시를 붙인다. lose 를 주면 그것을 잃어버린다."""
    text = prompt.split("\n[SECTION]\n")[-1].split("\n[REQUEST]")[0].strip()
    losses = {
        "heading": lambda t: "## 바꾼 제목\n" + t.split("\n", 1)[1],
        "code": lambda t: re.sub(r"^```.*?^```$", "", t, flags=re.S | re.M),
        "image": lambda t: re.sub(r"!\[[^\]]*\]\([^)]*\)", "", t),
        "table": lambda t: re.sub(r"<table.*?</table>", "", t, flags=re.S),
        "text": lambda t: t[:200],
    }
    lost = losses.get(o.get("lose"), str)(text)
    return lost + "\n\n" + REWRITTEN


def weak_items(prompt, o):
    """weak 에 적은 섹션마다 걸린 항목 하나."""
    sections = re.split(r"^(?=## )", prompt.split("[BLOG CONTENT]")[-1], flags=re.M)[1:]
    items = []
    for n in o.get("weak", []):
        passed = n <= len(sections) and sections[n - 1].count(REWRITTEN) >= int(o.get("rounds", 1))
        items.append({"category": "geo", "item": f"섹션 {n} 근거", "sections": [n],
                      "passed": passed, "score": 0.95 if passed else 0.4,
                      "message": "근거가 모자랍니다. 자료의 수치를 넣어 주세요"})
    return items


def body(stage, prompt, o):
    seed = hashlib.md5(prompt.encode()).hexdigest()
    if stage == "router":
        t = after(prompt, "주제") or "테스트 주제"
        d = {"slug": "fake-" + seed[:8], "title": f"{t[:40]} 정리", "category": "backend",
             "search_queries": ["q1", "q2"],
             "seo_keywords": ["FastAPI", "SSE", "SQLite", "비동기", "파이프라인"],
             "tags": ["fastapi", "sse"]}
        if o.get("formats"):
            d["recommended_format"] = o["formats"]
        return d
    if stage == "librarian":
        n = 1 if o.get("_mode") == "few_refs" else 4
        return {"references": [{"url": f"https://example.com/{seed[:6]}/{i}",
                                "title": f"문서 {seed[:4]}-{i}", "summary": "요약 문장입니다.",
                                "relevance_score": 0.9 - i * 0.05} for i in range(n)]}
    if stage == "outliner":
        n = int(o.get("sections", 6))
        fb = "(피드백 반영) " if "피드백" in prompt else ""
        outline = [
            {
                "section_number": i,
                "heading": f"섹션 {i} 핵심 개념",
                "key_points": [f"{fb}요점 {i}-1", f"요점 {i}-2"],
                "estimated_words": 1300,
            }
            for i in range(1, n + 1)
        ]
        return {"outline": outline, "total_sections": n, "estimated_total_words": 1300 * n}
    if stage == "image_plan":
        return {"images": [{"type": "svg", "filename": o.get("filename", "arch.svg"),
                            "alt": "구조도", "description": "구조",
                            "insert_after_heading": "섹션 2 핵심 개념"}]}
    if stage in ("validator", "oracle"):
        items = ["사실성", "논리 흐름", "가독성", "전문성", "독창성"] if stage == "oracle" else [
            f"정성 항목 {i}" for i in range(1, 14)]
        good = [{"category": "style", "item": x, "passed": True, "score": 95.0,
                 "message": "양호"} for x in items]
        return {"validations": good + weak_items(prompt, o)}
    return None


def main():
    a = sys.argv[1:]
    if a[:2] == ["auth", "status"]:
        logged_in = not control().get("default", {}).get("logged_out")
        print(json.dumps({"loggedIn": logged_in}))
        sys.exit(0 if logged_in else 1)
    if "--version" in a:
        stage, prompt = "version", ""
    else:
        prompt = sys.stdin.read()
        stage = next((s for s, m in MARKS if m in prompt[:1500]), "other")
    c = control()
    o = {**c.get("default", {}), **c.get("stages", {}).get(stage, {})}
    mode = o.get("mode", "ok")
    if o.get("match") and o["match"] not in re.split(SECTION_MARK, prompt)[-1][:200]:
        mode = "ok"
    if o.get("times") is not None and used(stage, mode) >= int(o["times"]):
        mode = "ok"
    o["_mode"] = mode
    log(stage, mode, "start")
    save_prompt(stage, prompt, o)
    if o.get("child"):
        subprocess.Popen(["sleep", str(CHILD_SLEEP)])  # CLI 가 띄운 자식까지 멈추는지 볼 때
    time.sleep(float(o.get("delay", 0.02)))
    if mode == "hang":
        while True:
            time.sleep(3600)
    if mode == "fail":
        sys.stderr.write(o.get("stderr", "fake failure: overloaded_error\n"))
        log(stage, mode, "end")
        sys.exit(1)
    if stage == "version":
        print("9.9.9 (fake Claude Code)")
        log(stage, mode, "end")
        return
    sid = "fake-" + str(os.getpid())
    emit({"type": "system", "subtype": "init", "session_id": sid, "tools": []})
    if mode == "truncated":
        sys.stdout.write('{"type":"assistant","message":{"content":[{"type":"text","te')
        log(stage, mode, "end")
        return
    data = body(stage, prompt, o)
    if stage == "section":
        heading = prompt.split("[CURRENT SECTION]")[-1].strip().splitlines()[0]
        n = int(o.get("chars", 1300))
        text = heading + "\n\n" + (SENT * (n // len(SENT) + 1))[:n] + "\n"
        if "섹션 2 " in heading:
            text += "\n```mermaid\nflowchart LR\n  A[요청] --> B[처리]\n```\n"
        if "섹션 3 " in heading:
            text += ("\n<table>\n<tr><th>항목</th><th>값</th></tr>\n"
                     "<tr><td>a</td><td>1</td></tr>\n</table>\n")
        if "섹션 4 " in heading:
            text += "\n```python\nprint('hello')\n```\n"
        if mode == "big":
            text += "가" * (int(o.get("bytes", 50_000_000)) // 3)
    elif stage == "image_gen":
        text = o.get("svg") or (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 300">'
            '<rect width="800" height="300" fill="#1a1a2e"/>'
            '<text x="40" y="150" fill="#e5e7eb" font-size="32">가짜 그림</text></svg>'
        )
    elif stage == "figure":
        text = o.get("svg") or "UNCHANGED"
    elif stage == "rewriter":
        text = rewrite(prompt, o)
    elif data is None:
        text = "OK"
    else:
        text = "```json\n" + json.dumps(data, ensure_ascii=False) + "\n```"
    if mode == "malformed":
        text = "죄송합니다. 요청하신 형식으로 정리하면 다음과 같습니다: {slug: 'x', title: "
    elif mode == "list":
        text = json.dumps([data], ensure_ascii=False)
    elif mode == "empty":
        text = ""
    content = [{"type": "text", "text": text}]
    emit({"type": "assistant", "message": {"role": "assistant", "content": content}})
    is_error = mode == "is_error"
    if is_error:
        text = o.get("text", "You've hit your session limit · resets 3:45pm")
    emit({"type": "result", "subtype": "success", "is_error": is_error, "duration_ms": 10,
          "num_turns": 1, "result": text, "session_id": sid, "total_cost_usd": 0.01,
          "usage": {"input_tokens": 1, "output_tokens": 1}})
    log(stage, mode, "end")


main()
