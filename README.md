<p align="center">
  <img src="docs/images/banner.svg" alt="Blog AI Agent Banner" width="100%">
</p>

<p align="center">
  <a href="https://github.com/JaylenAI/blog_ai_agent/actions"><img src="https://github.com/JaylenAI/blog_ai_agent/actions/workflows/ci.yml/badge.svg?branch=dev" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/cost%2Fpost-%240-success" alt="Cost: $0/post">
  <img src="https://img.shields.io/badge/version-v0.2.0-blue" alt="Version: v0.2.0">
  <img src="https://img.shields.io/badge/lang-한국어-red" alt="Language: Korean">
</p>

<p align="center">
  <a href="#빠른-시작">빠른 시작</a> &middot;
  <a href="#주요-기능">주요 기능</a> &middot;
  <a href="#아키텍처">아키텍처</a> &middot;
  <a href="docs/">문서</a> &middot;
  <a href="CONTRIBUTING.md">기여 가이드</a>
</p>

---

## 데모

<p align="center">
  <img src="docs/images/demo.gif" alt="Blog AI Agent 데모" width="100%">
</p>

> 3-pane 워크스페이스에서 주제를 입력하면 6단계 파이프라인이 실시간으로 진행됩니다. 오른쪽 패널에서 자동 검증 결과를 보고, 최종 검수를 마치면 발행할 글이 준비됩니다.

---

## 한 문장 정의

웹 브라우저에서 주제 한 줄을 입력하면, 6단계 파이프라인이 **자료조사 → 아웃라인 → 본문 작성 → 다이어그램 생성 → 검증 → 발행 준비**를 자동 수행합니다. Claude Max 구독 외 추가 비용 $0. 모든 단계는 실시간 SSE 스트리밍으로 화면에 표시되며, 두 번의 검수 게이트에서 사람이 방향을 잡습니다. Tistory 에 올리는 일은 사람이 합니다. 준비된 글을 복사해 붙이고, 올린 주소를 적으면 발행 완료로 바뀝니다.

---

## 주요 기능

<table>
<tr>
<td width="50%">

**6단계 자동화 파이프라인**

주제 분석 → 4갈래 병렬 자료조사 → 아웃라인 → 본문과 그림 → 자동 검증 → 발행 준비. 단계마다 결과를 남겨, 멈추거나 서버가 꺼져도 끊긴 곳부터 이어서 만듭니다.

</td>
<td width="50%">

**사람이 방향을 잡는 검수 게이트**

아웃라인과 최종 글, 두 번 멈춰 사람에게 묻습니다. 승인하거나, 고칠 점을 적어 다시 쓰게 합니다. 최종 검수에서는 고칠 섹션만 고를 수 있습니다. 최종 검수는 건너뛸 수 없습니다.

</td>
</tr>
<tr>
<td>

**SEO + AEO + GEO 자동 검증**

양식, 검색엔진(SEO), 답변엔진(AEO), 생성형 AI 인용(GEO)을 규칙과 AI 가 나눠 봅니다. 기준에 못 미치면 걸린 섹션만 최대 2번 고쳐 씁니다. 무엇을 보는지는 앱의 「자동 검증 항목」에 나옵니다.

</td>
<td>

**7가지 글 형식**

Concept, Tutorial, Comparison, Troubleshooting, Architecture, Review, Trend. 주제에 맞는 형식을 추천받거나 직접 고릅니다.

</td>
</tr>
<tr>
<td>

**끊기지 않는 실시간 진행**

섹션마다 「쓰는 중 → 완료」가 화면에 바로 나옵니다. 연결이 끊기면 놓친 부분부터 다시 받고, 창을 닫아도 글은 서버에서 계속 만들어집니다.

</td>
<td>

**편당 비용 $0**

Claude 구독만으로 동작합니다. 외부 LLM · 이미지 · 검색 API 를 쓰지 않습니다. 다이어그램은 Mermaid 로, 대표 그림은 PC 의 Chrome 으로 그립니다.

</td>
</tr>
<tr>
<td>

**글이 쌓여도 빠른 보관함**

제목과 본문을 함께 찾아 검색어가 나온 문장을 보여 줍니다. 상태 필터, 정렬, 화면 높이에 맞춘 쪽 넘김, 여러 글 한꺼번에 고치기를 지원합니다. <kbd>Ctrl</kbd> <kbd>K</kbd> 로 어디서든 글과 화면을 엽니다.

</td>
<td>

**어느 화면에서나**

휴대폰부터 울트라와이드까지 배치가 바뀝니다. 밝은 테마와 어두운 테마, 키보드만으로 쓰기, 「동작 줄이기」 설정을 지원합니다.

</td>
</tr>
</table>

---

## 아키텍처

### 시스템 구조

```mermaid
flowchart TD
    subgraph Web["웹 플랫폼"]
        FE["React 19 + Vite 6<br/>3-pane 워크스페이스"]
        BE["FastAPI<br/>SSE 스트리밍"]
    end

    FE <-->|HTTP / SSE| BE
    BE -->|subprocess| CLI["Claude Code CLI<br/>(구독)"]

    CLI --> S1["1. Router<br/>주제 분석 · 포맷 추천"]
    S1 --> S2["2. Researcher<br/>4갈래 병렬 조사"]
    S2 --> S3["3. Outliner<br/>아웃라인 생성"]
    S3 --> G1{Gate 1<br/>아웃라인 검수}
    G1 -->|승인| S4["4. Generator<br/>본문 + 다이어그램"]
    G1 -->|수정 요청| S3
    S4 --> S5["5. Validator<br/>자동 검증 · 고쳐 쓰기"]
    S5 --> G2{Gate 2<br/>최종 검수}
    G2 -->|승인| S6["6. Publisher<br/>발행 준비"]
    G2 -->|고른 섹션 수정| S5
    S5 -->|기준 미달 · 최대 2회| S5
```

### 기술 스택

| 영역 | 기술 | 비고 |
|------|------|------|
| **AI 엔진** | Claude Code CLI (subprocess) | 구독으로 동작, 추가 비용 없음 |
| **백엔드** | FastAPI + SQLAlchemy (async) + SQLite (FTS5) + Alembic | SSE 스트리밍, 서버가 뜰 때 DB 자동 업그레이드 |
| **프론트엔드** | React 19 + Vite 6 + Zustand 5 | zod 로 응답 확인, 모션은 CSS · Web Animations 만 사용 |
| **그림** | Mermaid + 설치된 Chrome | 없으면 다이어그램은 브라우저가 대신 그림 |
| **테스트** | pytest + Vitest + Playwright | 화면 시험 일부는 진짜 백엔드에 대고 실행 |
| **인프라** | Docker Compose + GitHub Actions | 타입 검사 · 린트 · 시험 · 이미지 빌드 |

---

## 빠른 시작

### 사전 요구사항

- Python 3.12+ / [uv](https://docs.astral.sh/uv/)
- Node.js 22+ / [pnpm](https://pnpm.io/)
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) — 로그인되어 있고, `claude --help` 에 `--safe-mode` 가 나오는 판
- (선택) Chrome 또는 Chromium — 대표 그림을 그릴 때 씁니다. 없으면 대표 그림만 빠집니다
- (선택) [mermaid-cli](https://github.com/mermaid-js/mermaid-cli) — 없으면 발행 화면이 다이어그램을 그립니다

### 로컬 설치

```bash
git clone https://github.com/JaylenAI/blog_ai_agent.git
cd blog_ai_agent

# 백엔드
cd backend
cp .env.example .env             # 바꿀 값이 있을 때만 (OBSIDIAN_VAULT_PATH 등)
uv sync                          # 의존성 설치
uv run python -m app             # 코드를 고치는 동안에는 --reload 를 붙인다

# 프론트엔드 (새 터미널)
cd frontend
pnpm install
pnpm dev
```

브라우저에서 `http://localhost:5173` 접속 → 주제 입력 → 생성 시작.

### Docker

Docker Compose 2.24 이상이 필요합니다. 이미지에 Claude Code CLI · mermaid-cli · Chromium · 한글 글꼴이 들어 있습니다.

```bash
docker compose up -d --build --wait
docker compose exec backend claude auth login    # 처음 한 번. 나온 주소에서 로그인하고 코드를 붙여 넣는다
```

`http://localhost` 접속. 로그인과 글은 볼륨에 남아 이미지를 다시 만들어도 지워지지 않습니다.

- **포트** — 로그인 화면이 없는 도구라 이 PC 에서만 열립니다. 이미 쓰는 포트라면 `WEB_PORT=8080 API_PORT=8001 docker compose up -d` 처럼 바꿉니다.
- **설정** — `backend/.env` 가 있으면 읽습니다. 컨테이너 안의 경로와 주소는 `docker-compose.yml` 이 정합니다.
- **Obsidian** — `docker-compose.override.yml` 로 볼트를 이어 주고, 화면의 설정에서 볼트 경로를 `/vault` 로 적습니다.

  ```yaml
  services:
    backend:
      volumes:
        - /내/볼트:/vault
  ```
- **0.1 에서 올릴 때** — 옛 이미지는 root 로 파일을 만들었습니다. 한 번만 주인을 바꿔 줍니다.
  `docker compose run --rm --no-deps --user root backend chown -R blog:blog data .sisyphus`

### 상태 확인

앱의 「시스템 상태」에서 Claude 로그인 · Mermaid · Chrome · DB · Obsidian 을 한눈에 봅니다. 터미널에서는 이렇게 봅니다.

```bash
curl -s http://localhost:8000/api/v1/health/detailed | python3 -m json.tool
```

---

## 사용법

### 글 만들기

1. 첫 화면에 주제를 적고 글 형식과 분량을 고릅니다. 예시 주제를 누르면 칸이 채워집니다.
2. 「생성 시작」을 누르면 오른쪽 패널에 진행 상황이 나옵니다.
3. **아웃라인 검수** — 본문으로 넘어가거나, 고칠 점을 적어 다시 받습니다.
4. **최종 검수** — 본문과 검증 결과를 읽고, 기계가 못 보는 여섯 가지를 확인합니다. 고칠 섹션을 골라 다시 쓰게 할 수 있습니다.
5. **발행 준비** — HTML 을 복사해 Tistory 에 붙이고, 올린 글의 주소를 적으면 발행 완료가 됩니다.

본문은 언제든 직접 고칠 수 있습니다. 고치기 전 본문은 히스토리에 남아 차이를 보고 되돌립니다.

### 메뉴

| 메뉴 | 하는 일 |
|------|------|
| 글 보관함 | 모든 글을 찾고, 거르고, 정렬하고, 여러 글을 한꺼번에 고친다 |
| 실행 기록 | 글마다 언제 무엇을 만들었는지, 어디서 멈췄는지 본다 |
| 알림 | 검수를 기다리는 글과 끝난 일 |
| 자료 조사원 · 글 작성 단계 · 자동 검증 항목 | 글이 어떻게 만들어지고 무엇을 확인하는지 |
| 글쓰기 규칙 | 블로그 양식 표준 |
| Tistory 연결 · 시스템 상태 · 종합 설정 | 블로그 주소, 도구 상태, 필자 · Obsidian · 웹훅 · 생성 설정 |

---

## API

서버를 띄우면 `http://localhost:8000/docs` 에서 모든 주소와 응답 모양을 보고 바로 불러 볼 수 있습니다.

| 그룹 | 하는 일 |
|------|------|
| `/api/v1/articles` | 글과 본문, 검색 · 통계, 버전, 그림, 발행 준비 · 발행 기록, Obsidian 저장 |
| `/api/v1/pipeline` | 글 만들기 시작 · 이어 하기 · 취소, 검수 승인과 수정 요청, 실행 기록, 진행 이벤트(SSE) |
| `/api/v1/formats` | 글 형식과 주제에 맞는 추천 |
| `/api/v1/settings` | 필자 · Obsidian · 생성 · 문체 설정, 글쓰기 규칙, 여러 글 한꺼번에 고치기 |
| `/api/v1/calendar` | 발행일과 발행 예정일. 예정일은 메모이며 자동으로 발행하지 않는다 |
| `/api/v1/webhooks` | 글이 끝났을 때 알릴 주소 |
| `/api/v1/health` | 서버와 도구의 상태 |

---

## 테스트

```bash
# 백엔드
cd backend
uv run ruff check app/ tests/ && uv run mypy app
uv run pytest tests/ -x -q

# 프론트엔드
cd frontend
pnpm typecheck && pnpm typecheck:test && pnpm lint
pnpm test
pnpm test:e2e                    # 가짜 CLI 를 쓰는 백엔드를 스스로 띄운다
```

Claude 를 부르지 않고 앱 전체를 써 보려면 가짜 CLI 로 서버를 띄웁니다. 글은 `backend/data/fake-8000` 에 따로 담기고, 띄울 때마다 비워집니다.

```bash
cd backend && uv run python scripts/serve_fake.py --port 8000
```

---

## 프로젝트 구조

```
blog_ai_agent/
├── backend/                        FastAPI 백엔드
│   ├── app/
│   │   ├── api/v1/                 REST · SSE 주소
│   │   ├── services/               글 · 실행 · 발행 · 상태 점검 등 업무 규칙
│   │   ├── pipeline/               단계 실행과 검수 게이트
│   │   │   ├── stages/             router → researcher → outliner → generator → validator → publisher
│   │   │   ├── subagents/          자료 조사원 넷 (공식 문서, GitHub, 영문 · 국내 블로그)
│   │   │   └── rules/              AI 없이 재는 검증 규칙
│   │   ├── claude/                 Claude CLI 실행 · 오류 풀이 · 프롬프트
│   │   ├── publishers/             마크다운 → Tistory HTML
│   │   ├── images/                 본문 그림 · 다이어그램 · 대표 그림
│   │   ├── formats/definitions/    글 형식 YAML
│   │   ├── db/ · models/           저장소, 스키마 업그레이드, 테이블
│   │   └── config.py               모든 설정과 기본값
│   ├── alembic/                    DB 스키마 버전
│   ├── scripts/serve_fake.py       가짜 CLI 로 띄우는 시험용 서버
│   └── tests/                      unit · integration
│
├── frontend/                       React + Vite 프론트엔드
│   ├── src/
│   │   ├── components/             화면 조각
│   │   ├── hooks/                  화면이 쓰는 상태와 동작
│   │   ├── services/               화면과 떨어진 로직 (실행 진행, 발행, 목록, 초안)
│   │   ├── stores/                 Zustand 스토어
│   │   ├── api/                    API 클라이언트와 응답 스키마
│   │   └── styles/                 디자인 토큰과 CSS
│   └── e2e/                        Playwright 시나리오
│
├── docs/                           기획 · 설계 문서 (Obsidian 볼트로도 열림)
├── docker-compose.yml              컨테이너 실행
└── .github/workflows/ci.yml        타입 검사 → 린트 → 시험 → 이미지 빌드
```

---

## 문서

| 문서 | 내용 |
|------|------|
| [Architecture](docs/05-architecture/) | 시스템 설계, 파이프라인, 이미지 생성 전략 |
| [Style Guide](docs/style-guide/blog-style.md) | 블로그 양식 표준 (톤, 구조, 분량, SEO 규칙) |
| [Milestones](docs/08-milestones.md) | Phase별 마일스톤 및 진행 상태 |
| [Manual Test](docs/09-manual-test-scenarios.md) | 수동 테스트 시나리오 |
| [Current Status](docs/CURRENT_STATUS.md) | 지금 되는 것과 안 되는 것 |
| [Changelog](CHANGELOG.md) | 버전별 변경 사항 |

---

## 검수 게이트 정책

이 프로젝트의 핵심 철학: **AI는 초안 생성기, 사람이 편집장.**

| Gate | 위치 | 묻는 질문 | 자동 건너뛰기 |
|------|------|----------|-------------|
| **Gate 1** | Outliner 완료 후 | "이 아웃라인으로 본문을 작성할까요?" | 시작할 때 「아웃라인 검수 건너뛰기」를 켠 경우만 |
| **Gate 2** | Validator 완료 후 | "이 글을 발행해도 될까요?" | **불가** |

---

## 기여

기여를 환영합니다. 개발 환경과 브랜치 · 커밋 규칙은 [CONTRIBUTING.md](CONTRIBUTING.md)를 참고해 주세요.

---

## 메인테이너

**Jaylen H** ([@JaylenAI](https://github.com/JaylenAI))

- 블로그: [AI의 정석 — jaylenhan.tistory.com](https://jaylenhan.tistory.com)

---

## 라이선스

MIT &copy; 2026 Jaylen H. [LICENSE](LICENSE) 참조.

---

> **이 프로젝트의 철학**: AI는 1차 초안 생성기로 두고, 사람이 두 번의 검수 게이트에서 방향을 잡는다.
> 자동화의 목적은 작가를 대체하는 것이 아니라, 작가가 사고에 집중하도록 보일러플레이트를 제거하는 것이다.
