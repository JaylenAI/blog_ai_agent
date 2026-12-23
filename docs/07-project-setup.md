---
tags:
  - project/blog-ai-agent
  - phase/7
date: 2026-05-21
created: 2026-05-21
updated: 2026-12-24
aliases:
  - Project Setup
  - Phase 7
  - 프로젝트 셋업
status: active
related:
  - "[[05-architecture/README]]"
  - "[[05-architecture/tech-stack]]"
  - "[[06-ux-design]]"
  - "[[08-milestones]]"
  - "[[09-manual-test-scenarios]]"
---

# Phase 7 — 프로젝트 셋업

> 처음 받아 띄우고, 고치고, 확인하는 방법. 글을 쓰기만 할 때는 [README](../README.md) 의 「빠른 시작」이면 충분하다.

---

## 1. 필요한 것

| 도구 | 판 | 확인 |
|------|------|------|
| Python | 3.12 이상 | `python3 --version` |
| uv | 최신 | `uv --version` |
| Node.js · pnpm | 22 이상 · 10 | `node --version`, `pnpm --version` |
| Claude Code CLI | `--safe-mode` 가 있는 판 | `claude --help \| grep safe-mode` |
| (선택) Chrome · Chromium | - | 대표 그림을 그린다 |
| (선택) mermaid-cli | 11 · 12 | 없으면 발행 화면이 다이어그램을 그린다 |

Docker 로 띄우면 위의 것이 이미지에 모두 들어 있다. Claude 로그인만 하면 된다.

## 2. 받아서 띄우기

```bash
git clone https://github.com/JaylenAI/blog_ai_agent.git
cd blog_ai_agent/backend
uv sync
uv run python -m app --reload       # http://localhost:8000, 문서는 /docs

cd ../frontend
pnpm install
pnpm dev                            # http://localhost:5173
```

Claude 를 부르지 않고 화면을 고칠 때는 가짜 CLI 로 띄운다. 쓰던 글과 설정은 건드리지 않는다.

```bash
cd backend && uv run python scripts/serve_fake.py --port 8000
```

## 3. 설정

모든 설정과 기본값은 `backend/app/config.py` 에 있다. 바꿀 것만 `backend/.env` 에 적는다. 이름과 설명은 `backend/.env.example` 을 본다. 필자 · Obsidian · 문체 · 생성 설정은 앱의 「종합 설정」에서 바꾼다.

## 4. 폴더

| 자리 | 내용 |
|------|------|
| `backend/app/` | 서버. 계층은 [[05-architecture/README]] |
| `backend/data/` | DB 와 설정 (커밋하지 않는다) |
| `backend/.sisyphus/` | 글 폴더 (커밋하지 않는다) |
| `backend/alembic/versions/` | DB 스키마의 변경 |
| `frontend/src/` | 화면 |
| `frontend/e2e/` | 앱 전체를 누르는 시험 |

## 5. 고칠 때

**DB 스키마** — `models/` 를 고친 뒤 마이그레이션을 만든다. 서버가 뜰 때 백업하고 올린다.

```bash
cd backend && uv run alembic revision --autogenerate -m "무엇을 바꾸는지"
```

**글 형식** — `backend/app/formats/definitions/` 에 YAML 을 더하면 화면에 나온다.

**검증 항목** — 규칙은 `pipeline/rules/` 에 쓰고 `rules/__init__.py` 의 `RULES` 에 더한다. AI 가 보는 항목은 `pipeline/validation_items.py` 에 적는다. 화면의 목록은 서버에서 받는다.

**색과 간격** — `frontend/src/styles/tokens.css` 와 `theme.css` 의 변수를 쓴다.

## 6. 확인

```bash
cd backend
uv run ruff check app/ tests/ && uv run mypy app && uv run pytest tests/ -x -q

cd ../frontend
pnpm typecheck && pnpm typecheck:test && pnpm lint && pnpm test && pnpm test:e2e
```

같은 것을 GitHub Actions 가 `dev` · `main` 에 올릴 때마다 돌리고, Docker 이미지를 만들어 띄워 본다. 자동으로 볼 수 없는 것은 [[09-manual-test-scenarios]] 를 따라 직접 본다.

## 7. 보안

- `.env` 와 글 폴더, DB 는 커밋하지 않는다
- 서버는 `127.0.0.1` 에만 연다. 로그인 기능이 없으므로 바깥에 열지 않는다
- 카카오 · Tistory 로그인 정보를 어디에도 적지 않는다
- 유료 외부 API 를 부르지 않는다

브랜치와 커밋 규칙은 [CONTRIBUTING.md](../CONTRIBUTING.md) 에 있다.

---

> **이전**: [[06-ux-design|Phase 6 · UX/UI 설계]] · **다음**: [[08-milestones|Phase 8 · 마일스톤]]
