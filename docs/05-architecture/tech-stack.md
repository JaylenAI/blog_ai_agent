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
  - 기술 스택
  - Tech Stack
status: active
related:
  - "[[README]]"
  - "[[pipeline-stages]]"
---

# 기술 스택

> 판 번호는 `backend/pyproject.toml` · `backend/uv.lock`, `frontend/package.json` · `pnpm-lock.yaml` 이 정본이다.

---

## 쓰는 것

| 영역 | 기술 | 고른 이유 |
|------|------|------|
| AI | Claude Code CLI (subprocess) | 구독만으로 글쓰기와 웹 검색을 함께 쓴다. API 키가 없다 |
| 서버 | FastAPI · Pydantic · uvicorn | 비동기 subprocess 와 SSE 를 한 프로세스에서 다룬다 |
| 저장 | SQLite (WAL, FTS5) · SQLAlchemy async · Alembic | 혼자 쓰는 앱에 DB 서버를 두지 않는다. 한국어 본문 검색도 색인으로 한다 |
| 화면 | React 19 · Vite 6 · Zustand 5 | 쪼개 받는 화면, 작은 상태 저장소 |
| 확인 | zod | 서버 응답을 화면 경계에서 한 번 확인한다 |
| 모양 | CSS 변수와 `@layer`, Tailwind 4 의 테마 토큰 | 모션은 CSS · Web Animations · View Transitions 로 만든다. 모션 라이브러리를 두지 않는다 |
| 그림 | Mermaid · 설치된 Chrome | 글자가 깨지지 않고, 글로 고칠 수 있고, 돈이 들지 않는다 |
| 파이썬 환경 | uv | pip · poetry 를 섞지 않는다 |
| 시험 | pytest · Vitest · Playwright | 가짜 CLI 로 앱 전체를 돌린다 |
| 배포 | Docker Compose · nginx | 화면은 정적 파일, `/api` 만 서버로 넘긴다 |

Python 의존성에 Playwright 는 없다. Playwright 는 화면 시험에만 쓴다. 대표 그림과 다이어그램은 PC 에 있는 Chrome 을 명령으로 부른다.

## 비용

| 항목 | 편당 |
|------|------|
| Claude 구독에 포함된 사용량 | 추가 비용 없음 |
| 웹 검색 · 그림 · 저장 | 없음 |

## 검토하고 쓰지 않은 것 (2026-05)

| 기술 | 쓰지 않은 이유 |
|------|------|
| LangGraph · CrewAI · AutoGen | API 비용이 들고, 단계가 정해진 일에 그래프 실행기가 필요하지 않다 |
| Tavily · Exa · Serper | 유료, API 키 관리 |
| DALL-E · FLUX · Midjourney | 유료, 그림 속 한국어가 깨지고 기술 다이어그램에 맞지 않는다 |
| PostgreSQL · Redis | 혼자 쓰는 앱에 서버를 더 띄울 이유가 없다 |
| Velog · Hashnode | 이미 운영하는 글이 Tistory 에 있다 |
| Tistory 에디터 자동 조작 | 에디터가 바뀔 때마다 깨진다 ([[publishing-strategy]]) |

---

## 🔗 관련 문서

- [[README|아키텍처 개요]] · [[../02-benchmark|기술 벤치마크 (Phase 2)]]
