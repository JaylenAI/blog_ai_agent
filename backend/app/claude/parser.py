import json
import re
from typing import Any


class ResultCollector:
    """stream-json 을 한 줄씩 받아 마지막 답만 남긴다. 중간 이벤트는 쌓아 두지 않는다."""

    def __init__(self) -> None:
        self.text = ""
        self.session_id = ""
        self.cost_usd = 0.0
        self.is_error = False
        self.finished = False
        # 실패했을 때 CLI 가 알려 준 오류 종류 (rate_limit, authentication_failed 등)
        self.error_code = ""

    def feed(self, line: str) -> None:
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            return
        if not isinstance(event, dict):
            return
        if error := event.get("error"):
            self.error_code = str(error)
        if event.get("type") != "result":
            return
        self.finished = True
        self.is_error = bool(event.get("is_error"))
        self.text = str(event.get("result") or "")
        self.session_id = str(event.get("session_id") or "")
        self.cost_usd = float(event.get("total_cost_usd") or 0.0)


def extract_json(text: str) -> dict[str, Any] | list[Any]:
    text = text.strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if match:
        try:
            return json.loads(match.group(1).strip())
        except json.JSONDecodeError:
            pass

    for start_char, end_char in [("{", "}"), ("[", "]")]:
        first = text.find(start_char)
        last = text.rfind(end_char)
        if first != -1 and last > first:
            try:
                return json.loads(text[first : last + 1])
            except json.JSONDecodeError:
                continue

    raise ValueError(f"응답에서 JSON 을 찾지 못했습니다: {text[:200] or '빈 응답'}")
