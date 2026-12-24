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
  - 아키텍처 설계
  - Phase 5
  - 시스템 설계
status: active
related:
  - "[[_index]]"
  - "[[04-requirements]]"
  - "[[06-ux-design]]"
---

# Phase 5 · 시스템 아키텍처

> 이 문서와 하위 문서는 **지금 코드가 하는 일**을 적는다. 기획 때 검토한 선택지는 [[tech-stack]] 의 마지막 절에 있다.
> 주소와 응답 모양은 서버의 `/docs` (OpenAPI), 설정과 기본값은 `backend/app/config.py` 가 정본이다.

---

## 5-0. 한눈에

```mermaid
flowchart LR
    subgraph Browser["브라우저"]
        UI["React 화면"]
    end
    subgraph Server["FastAPI (프로세스 하나)"]
        API["API"] --> RM["RunManager<br/>실행을 띄우고 이어 듣고 멈춘다"]
        RM --> ORC["Orchestrator<br/>단계를 차례로 돌린다"]
        API --> SVC["services<br/>글 · 발행 · 설정"]
    end
    subgraph Local["내 PC"]
        CLI["Claude Code CLI"]
        CH["Chrome · mermaid-cli"]
        DB[("SQLite<br/>글 · 실행 · 이벤트 · 검색 색인")]
        FS[("글 폴더<br/>본문 · 그림 · 버전")]
        VT[("Obsidian 볼트")]
    end
    UI <-->|"REST · SSE"| API
    ORC --> CLI
    ORC --> CH
    ORC --> FS
    RM --> DB
    SVC --> DB & FS & VT
```

- **외부로 나가는 것**은 Claude CLI 의 통신과 사용자가 등록한 웹훅뿐이다
- **Tistory 에 올리는 일**은 사람이 한다 ([[publishing-strategy]])
- 서버는 **프로세스 하나**로 띄운다. 돌고 있는 실행과 듣는 쪽을 메모리에서 잇기 때문이다

## 5-1. 하위 문서

| 문서 | 내용 |
|------|------|
| [[pipeline-stages]] | 단계마다 무엇을 받고 남기는지, 멈췄을 때 어떻게 이어지는지 |
| [[research-strategy]] | 자료 조사원 넷이 자료를 모으는 방법 |
| [[content-format]] | SEO · AEO · GEO 글 양식 |
| [[validator-design]] | 검증 항목과 자동 고쳐 쓰기 |
| [[image-pipeline]] | 본문 그림 · 다이어그램 · 대표 그림 |
| [[publishing-strategy]] | Tistory 용 HTML 과 발행 준비 |
| [[tech-stack]] | 쓰는 기술과 이유, 쓰지 않은 것 |

## 5-2. 계층과 규칙

```
api/v1  →  services  →  db/repositories · utils/file_manager
                    ↘  pipeline  →  claude · images · publishers
```

| 계층 | 맡는 일 | 하지 않는 일 |
|------|------|------|
| `api/` | 요청 확인, 응답 모양, 오류 번역 | 업무 규칙 |
| `services/` | 글 · 실행 · 발행 · 설정의 규칙, DB 저장 시점 | HTTP |
| `pipeline/` | 단계 실행과 검수 게이트 | DB 쓰기 (실행 상태는 RunManager 가 적는다) |
| `claude/` | CLI 프로세스, 재시도, 오류 풀이, 프롬프트 | 글의 규칙 |
| `publishers/` · `images/` | 변환과 그리기 | 상태 저장 |
| `db/repositories/` | 질의 | 규칙 |

값은 주인이 한 곳이다. 서버 설정은 `config.py`, 화면에서 바꾸는 설정은 `services/user_settings.py`, 글 형식은 `formats/definitions/*.yaml`, 검증 항목은 `pipeline/validation_items.py` 가 갖는다. 화면은 단계 · 항목 · 형식을 서버에서 받아 그린다.

## 5-3. 저장하는 것

**DB (SQLite, WAL)** — 글의 상태와 메타, 실행과 이벤트, 검증 결과, 웹훅, 전문 검색 색인(FTS5). 스키마는 Alembic 이 관리하고 서버가 뜰 때 올린다. 올리기 전에 백업을 남긴다.

**글 폴더** — `SISYPHUS_DIR/<주제 슬러그>/`. 같은 주제를 다시 만들면 뒤에 번호가 붙는다.

| 파일 | 쓰는 단계 | 내용 |
|------|------|------|
| `meta.json` | Router | 제목, 분류, 글 형식, 읽는 사람, 키워드, 검색어 |
| `references.json` | Researcher | 모은 자료 |
| `outline.json` | Outliner | 섹션 제목과 요점, 예상 분량 |
| `drafts/` | Generator · Validator | 받은 답. 끝나면 비운다 |
| `final.md` | Generator | **지금 본문** |
| `versions/*.md` | 본문이 바뀔 때마다 | 바뀌기 전 본문 (기본 10개) |
| `images/` | Generator | 본문 그림(SVG)과 `thumbnail.png` |
| `image_plan.json` · `image_results.json` | Generator | 그림 계획과 결과 |
| `critique.json` | Validator | 검증 결과와 고쳐 쓴 기록 |
| `drawings/*.png` | Publisher · 브라우저 | 발행용 그림. 이름이 내용으로 정해진다 |
| `tistory.html` | Publisher | 내보낸 HTML |
| `obsidian.json` | Obsidian 저장 | 저장한 노트의 자리와 지문 |

## 5-4. 실행이 끊기지 않게

```mermaid
sequenceDiagram
    participant UI as 화면
    participant RM as RunManager
    participant O as Orchestrator
    participant DB as SQLite
    UI->>RM: 시작
    RM->>DB: 실행을 적는다
    RM->>O: 요청과 따로 돌린다
    loop 단계마다
        O-->>RM: 이벤트
        RM->>DB: 먼저 적고
        RM-->>UI: 그다음 보낸다 (SSE)
    end
    Note over UI: 연결이 끊김
    UI->>RM: 마지막으로 받은 이벤트 다음부터
    RM-->>UI: 놓친 것부터 이어서
```

- 화면을 닫아도 실행은 서버에서 계속된다
- 서버가 꺼지면 돌던 실행은 「멈춤」이 되고, 멈춘 단계부터 이어서 한다. 이미 받은 답은 다시 묻지 않는다
- 한꺼번에 쓰는 글은 하나, 나머지는 차례를 기다린다. CLI 는 서버 전체에서 최대 4개다
- 화면은 신호가 끊긴 것을 스스로 알아채고 다시 잇는다

---

## 🔗 다음 문서

- [[06-ux-design|Phase 6 · UX/UI 설계]]
- [[07-project-setup|Phase 7 · 프로젝트 셋업]]
