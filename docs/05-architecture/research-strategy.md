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
  - 자료수집 전략
  - Research Strategy
  - 3채널 자료수집
status: active
related:
  - "[[README]]"
  - "[[pipeline-stages]]"
  - "[[content-format]]"
---

# 자료 조사

> 구현: `backend/app/pipeline/stages/s2_researcher.py`, `pipeline/subagents/`, `pipeline/sources.py`, `claude/prompts/librarian.py`

---

## 네 갈래

| 갈래 | 찾는 곳 | 본문에서 쓰는 곳 |
|------|------|------|
| 공식 문서 | 공식 가이드 · 논문 · 표준 문서 | 정의, 구조, 사용법의 근거 |
| GitHub | 구현 프로젝트와 예제 코드 | 코드 예시, 실습 |
| 영문 블로그 | 해외 기술 블로그 | 비교, 실무 경험 |
| 국내 블로그 | 한국어 기술 블로그 | 용어와 표현, 국내 사례 |

갈래의 이름과 설명은 `pipeline/sources.py` 한 곳에 있고, 화면의 「자료 조사원」도 이것을 받아 그린다.

## 흐름

```mermaid
flowchart LR
    R["Router 가 정한 검색어"] --> A["공식 문서"] & B["GitHub"] & C["영문 블로그"] & D["국내 블로그"]
    A & B & C & D --> M["주소가 같은 자료 합치기<br/>관련도 순 정렬"] --> F["references.json"]
```

- 네 갈래가 동시에 돈다. 쓰는 도구는 Claude Code 에 든 `WebSearch` 와 `WebFetch` 뿐이다
- 갈래마다 시작 · 끝 · 찾은 수를 화면에 알린다
- 자료 하나는 주소 · 제목 · 요약 · 갈래 · 관련도를 갖는다

## 모자랄 때

| 상황 | 하는 일 |
|------|------|
| 한 갈래가 실패 | 나머지로 이어 가고, 어느 갈래가 왜 실패했는지 보여 준다 |
| 늦은 갈래 | 단계 시간의 90% 에서 접고 모은 자료를 저장한다 |
| 찾은 수가 기준(`MIN_REFERENCES`, 기본 8)보다 적음 | 멈추고, 몇 건이 모자란지와 실패한 갈래를 말한다. 추측으로 채우지 않는다. 재시도하면 이 단계부터 다시 찾는다 |

「찾았는데 없었다」와 「찾지 못했다」는 다른 말로 보여 준다.

## 자료를 쓰는 규칙

- 본문에 참고 자료 목록 섹션을 만들지 않는다 ([[../style-guide/blog-style|양식 표준]])
- 자료는 오른쪽 「자료」 탭과 발행 준비의 「참고자료」 탭에서 본다
- 바깥 글에는 무엇이든 적혀 있을 수 있다. 조사원에게는 웹을 찾는 도구만 주고, 본문을 쓰는 단계에는 도구를 주지 않는다

## 아직 없는 것

주소나 글을 직접 붙여 자료로 쓰는 기능, 로그인이 필요한 페이지를 읽는 기능은 없다.

---

## 🔗 관련 문서

- [[pipeline-stages|단계 상세]] · [[content-format|글 양식]]
