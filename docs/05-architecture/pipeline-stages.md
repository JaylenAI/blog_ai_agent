---
tags:
  - project/blog-ai-agent
  - phase/5
  - docs/architecture
  - status/active
date: 2026-05-21
created: 2026-05-21
updated: 2026-12-24
aliases:
  - 파이프라인 상세
  - 6 Stage
status: active
related:
  - "[[README]]"
  - "[[research-strategy]]"
  - "[[content-format]]"
  - "[[validator-design]]"
---

# 6 Stage 파이프라인 상세

> 구현: `backend/app/pipeline/`. 단계의 이름과 순서는 `models/pipeline_run.py` 의 `PipelineStage`, 조립은 `pipeline/plan.py`.

---

## 전체 요약

| 단계 | 이름 | Claude 호출 | 남기는 것 |
|------|------|------|------|
| 1 | Router | 1번 | `meta.json` |
| 2 | Researcher | 4번 (병렬, 웹 검색) | `references.json` |
| 3 | Outliner | 1번 | `outline.json` |
| - | **Gate 1** | - | 사람이 승인하거나 고칠 점을 적는다 |
| 4 | Generator | 섹션마다 1번 + 그림 | `final.md`, `images/` |
| 5 | Validator | 평가 1번 + 고쳐 쓰기 | `critique.json` |
| - | **Gate 2** | - | 사람이 승인하거나 고칠 섹션을 고른다 |
| 6 | Publisher | 없음 | `tistory.html`, `drawings/`, Obsidian 노트 |

```mermaid
stateDiagram-v2
    [*] --> 대기: 시작
    대기 --> 실행중: 차례가 옴
    실행중 --> 검수대기: Gate 1 · Gate 2
    검수대기 --> 실행중: 승인 · 수정 요청
    실행중 --> 완료
    실행중 --> 실패: 오류 · 시간 초과
    실행중 --> 멈춤: 서버가 꺼짐
    실패 --> 실행중: 재시도
    멈춤 --> 실행중: 이어서 하기
    실행중 --> 취소
    검수대기 --> 취소
```

## Stage 1 · Router

주제와 고른 형식 · 분량을 받아 제목, 분류, SEO 키워드(발행 때 태그가 된다), 검색어를 정한다. 형식을 고르지 않았으면 주제에 맞는 것을 고른다. 분량은 양식 표준의 세 단계(표준 · 장문 · 초장문)를 따른다.

## Stage 2 · Researcher

자료 조사원 넷이 동시에 웹을 찾는다. 한 갈래가 실패해도 나머지로 이어 가고, 실패한 갈래와 이유를 화면에 보여 준다. 시간이 모자라면 늦은 갈래만 접고 모은 자료를 저장한다. 모은 자료가 기준보다 적으면 멈추고 이유를 말한다. 자세한 것은 [[research-strategy]].

## Stage 3 · Outliner

자료와 양식 규칙으로 섹션 제목과 요점을 짠다. 수정 요청이 오면 요청을 반영해 다시 짜고, 화면은 앞의 것과 달라진 곳을 표시한다.

### Gate 1 · 아웃라인 검수

승인하면 본문으로 넘어간다. 고칠 점을 적으면 아웃라인을 다시 받는다. 시작할 때 「아웃라인 검수 건너뛰기」를 켠 경우에만 멈추지 않는다.

## Stage 4 · Generator

섹션을 차례로 쓴다. 바로 앞 섹션 셋과 그보다 앞 섹션의 코드, 전체 아웃라인, 자료를 함께 준다. 분량은 아웃라인 검수에서 승인한 값을 따른다. 섹션을 받을 때마다 저장하므로 도중에 멈춰도 쓴 섹션은 다시 묻지 않는다.

본문을 다 쓰면 그림을 계획하고 그린 뒤 대표 그림을 그린다. 그림이 실패해도 글은 남고, 실패한 이유를 보여 준다. 자세한 것은 [[image-pipeline]].

## Stage 5 · Validator

규칙과 AI 평가로 검증하고, 기준에 못 미치면 걸린 섹션만 고쳐 쓴다. 자세한 것은 [[validator-design]].

### Gate 2 · 최종 검수

**건너뛸 수 없다.** 본문과 검증 결과를 보고 승인하거나, 고칠 섹션을 골라 요청을 적는다. 요청하지 않은 섹션은 한 글자도 바뀌지 않는다. 고친 섹션에 그림이 있으면 고친 글과 맞는지 보고, 어긋난 그림만 새 파일로 다시 그린다. 앞 그림은 이전 본문을 되돌릴 때 쓴다.

## Stage 6 · Publisher

다이어그램과 SVG 를 PNG 로 그리고, Tistory 용 HTML 을 만들고, 설정에 따라 Obsidian 에 노트를 저장한다. 끝나면 글은 「발행 준비 완료」가 된다. 자세한 것은 [[publishing-strategy]].

---

## 시간과 실패

| 상황 | 하는 일 |
|------|------|
| 단계가 오래 걸림 | 마지막 소식부터 잰 시간이 단계별 한도(`*_TIMEOUT`)를 넘으면 멈춘다. 쓰고 있는 긴 글은 끊기지 않는다 |
| CLI 가 잠깐 실패 | 기다렸다가 다시 부른다. 로그인 · 사용량 한도처럼 다시 불러도 같은 것은 바로 멈추고 이유를 말한다 |
| 답의 형식이 어긋남 | 한 번 더 묻는다 |
| 같은 글을 두 번 시작 | 막는다 (DB 제약) |
| 취소 | CLI 와 그 자식까지 거두고 「취소」로 적는다 |

## CLI 를 부르는 방법

- 프롬프트는 표준 입력으로 보낸다
- `--safe-mode` 로 개인 지침 · 훅 · MCP 를 불러오지 않는다. 글과 상관없는 도구와 토큰을 막는다
- 웹 검색 도구는 Researcher 에게만 준다. 다른 단계는 글자로 답하는 것만 할 수 있다

---

## 🔗 관련 문서

- [[research-strategy|자료 조사]] · [[content-format|글 양식]] · [[validator-design|검증]] · [[image-pipeline|그림]] · [[publishing-strategy|발행 준비]]
