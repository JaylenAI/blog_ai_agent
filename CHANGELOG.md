# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

이 프로젝트의 모든 주요 변경 사항을 기록합니다.
[Keep a Changelog](https://keepachangelog.com/) 형식을 따르며,
[유의적 버전](https://semver.org/lang/ko/)을 준수합니다.

---

## EN v0.2.0 — Runs That Survive, a New UI, and a Docker Image That Works

> Release date: 2026-12-24

### Added
- **Resumable runs** — a run is no longer tied to the browser tab. Reloading replays missed events; a server restart marks the run as stopped, tells you on the next visit, and resumes from the unfinished stage without rewriting finished sections.
- **Automatic rewrite** — when validation falls below the threshold, only the failing sections are rewritten, up to twice, and only improvements are kept.
- **Outline and section-level revision** — Gate 1 redraws the outline from your note, lists each section's points and shows what changed. Gate 2 rewrites only the sections you select and redraws a figure when it no longer matches the text.
- **Library and run history** — server-side search over titles and bodies (SQLite FTS5), status filters, sorting, pagination fitted to the window, bulk edit, and undo after delete.
- **Version history** — earlier bodies are kept, compared side by side and restorable. Unsaved edits survive a reload.
- **Publish kit** — diagrams and SVGs become PNGs, images are embedded or listed for upload, and entering the Tistory URL marks the post as published.
- **Thumbnail** — drawn with the installed Chrome from the title and category.
- **Quick open** (<kbd>Ctrl</kbd> <kbd>K</kbd>), full keyboard access, dark theme transitions, and motion that switches off with the OS "reduce motion" setting.
- **Working Docker image** — Claude Code CLI, mermaid-cli, Chromium and Korean fonts included. Non-root, bound to 127.0.0.1.

### Fixed
- 50 backend defects found in a full review: lost gate decisions, runs stuck after a cancel, webhooks lost on restart, images placed inside code blocks, dates shifted by time zone, and others.
- Publish HTML is sanitized, and its structured data follows the style guide (`TechArticle`, a 100–150 character description).
- Personal Claude instructions and MCP tools are no longer loaded into every call, which cuts the fixed input of a call from about 42,000 to 2,400 tokens.
- Article length is counted the way a reader reads it. Code, table tags, images and link targets used to count, so table-heavy articles were rewritten for being "too long". Existing articles are recounted on start.
- Sections follow the length approved at Gate 1, headings carry the SEO keywords, and later sections reuse names and values from earlier code.

### Changed
- One entry point: `uv run python -m app`. The two `.env.example` files are merged into `backend/.env.example`.
- `GET /api/v1/pipeline/runs` returns a page object. `PATCH /api/v1/articles/{id}` no longer accepts server-counted fields. Some health response fields were renamed.
- The dashboard, run history and bulk edit dialogs are replaced by the library and run history screens.
- First load is about 137 KB gzipped (was 380 KB), excluding web fonts.

### Removed
- Unused Tistory and WordPress auto-publishing code. Posting is done by you.

### Upgrade
- The database migrates itself on start.
- Docker volumes from v0.1.x belong to root. Run `docker compose run --rm --no-deps --user root backend chown -R blog:blog data .sisyphus` once.
- Docker Compose 2.24 or later is required.

---

## KR v0.2.0 — 끊기지 않는 실행, 새 화면, 쓸 수 있는 Docker 이미지

> 릴리스 날짜: 2026-12-24

### 추가
- **이어 하기** — 실행이 브라우저 탭과 따로 돈다. 새로 고치면 놓친 이벤트부터 다시 받고, 서버가 꺼졌다 켜지면 다시 들어왔을 때 알려 주고 멈춘 단계부터 이어 한다. 다 쓴 섹션은 다시 쓰지 않는다.
- **자동 고쳐 쓰기** — 검증이 기준에 못 미치면 걸린 섹션만 최대 2번 고쳐 쓰고, 나아진 것만 받아들인다.
- **검수에서 수정 요청** — 아웃라인은 섹션마다 다룰 내용을 보여 주고, 적은 내용대로 다시 짠 뒤 달라진 곳을 표시한다. 최종 검수에서는 고른 섹션만 다시 쓰고, 글과 어긋난 그림도 다시 그린다.
- **글 보관함과 실행 기록** — 제목과 본문 검색(SQLite FTS5), 상태 필터, 정렬, 화면에 맞춘 쪽 넘김, 한꺼번에 고치기, 지운 뒤 되돌리기.
- **이전 본문** — 바뀌기 전 본문을 남겨 나란히 비교하고 되돌린다. 저장하지 않은 글은 새로 고쳐도 남는다.
- **발행 준비** — 다이어그램과 SVG 를 PNG 로 바꾸고, 그림을 글에 넣거나 올릴 자리를 표시한다. Tistory 주소를 적으면 발행 완료가 된다.
- **대표 그림** — 설치된 Chrome 으로 제목과 분류를 그린다.
- **빠른 이동**(<kbd>Ctrl</kbd> <kbd>K</kbd>), 키보드만으로 쓰기, 테마 전환, 모션. 운영체제의 「동작 줄이기」를 켜면 움직이지 않는다.
- **쓸 수 있는 Docker 이미지** — Claude Code CLI, mermaid-cli, Chromium, 한글 글꼴이 들어 있다. root 가 아닌 사용자로 돌고 127.0.0.1 에만 연다.

### 수정
- 전수 점검에서 찾은 백엔드 결함 50건: 검수 결정이 사라짐, 취소한 뒤 DB 가 잠김, 재시작하면 웹훅이 사라짐, 그림이 코드 블록에 들어감, 시간대에 따라 날짜가 밀림 등.
- 발행 HTML 을 걸러 내고, 구조화 데이터를 양식 표준에 맞춘다(`TechArticle`, 100~150자 설명).
- 개인 Claude 지침과 MCP 도구가 모든 호출에 실리던 문제. 호출마다 고정으로 드는 입력이 약 42,000 에서 2,400 토큰으로 줄었다.
- 분량을 독자가 읽는 글자로 센다. 코드와 표 태그, 그림, 링크 주소까지 세어, 표가 많은 글이 길다는 이유로 다시 쓰이던 문제를 고쳤다. 있던 글은 서버가 켜질 때 다시 센다.
- 섹션은 아웃라인 검수에서 승인한 분량을 따르고, 제목에 SEO 키워드가 들어가며, 뒤 섹션이 앞 코드의 이름과 값을 이어 쓴다.

### 변경
- 띄우는 명령은 `uv run python -m app` 하나다. `.env.example` 두 개를 `backend/.env.example` 로 합쳤다.
- `GET /api/v1/pipeline/runs` 는 쪽 단위로 답한다. `PATCH /api/v1/articles/{id}` 는 서버가 세는 값을 받지 않는다. 상태 확인 응답의 필드 이름이 바뀌었다.
- 대시보드 · 실행 이력 · 일괄 편집 창을 글 보관함과 실행 기록 화면으로 바꿨다.
- 첫 화면이 받는 양은 gzip 기준 약 137KB 다(전에는 380KB, 웹 글꼴 제외).

### 제거
- 쓰지 않던 Tistory · WordPress 자동 게시 코드. 올리는 일은 사람이 한다.

### 올리는 방법
- DB 는 시작할 때 스스로 바뀐다.
- v0.1.x 의 Docker 볼륨은 root 소유다. `docker compose run --rm --no-deps --user root backend chown -R blog:blog data .sisyphus` 를 한 번 실행한다.
- Docker Compose 2.24 이상이 필요하다.

---

## EN v0.1.1 — Markdown Fence Fix + E2E Stabilization + Dependency Cleanup

> Release date: 2026-06-01

### Added
- **`strip_wrapping_code_fence` utility** — backend (`app/utils/markdown.py`) and frontend (`components/editor/strip-fence.ts`) helpers that remove an outer ` ```markdown ` fence wrapping an entire document while preserving real inner code blocks (` ```bash ` etc.). 14 new unit tests (7 backend + 7 frontend).
- **Rate-limit exempt paths** — `RateLimiterMiddleware` now skips monitoring endpoints (`/api/v1/health*`), so liveness checks never return 429. 2 new tests.
- **`E2E_PORT` / `E2E_HOST` env support** — `playwright.config.ts` reads the target port from env with `strictPort`, so tests no longer break when port 5173 is occupied by another app.
- **`dismissModalIfPresent` E2E helper** — closes a restored Gate modal whose scrim would otherwise intercept sidebar clicks.

### Fixed
- **```markdown fence pollution** — Generator (Claude) wrapped the whole article in a ` ```markdown ... ``` ` fence, causing the renderer to show the entire body as one code block. Fixed at the generation layer (`SectionWriter`, `s4_generator`), reinforced in the Generator prompt, and defended at the render layer (`MarkdownRenderer`).
- **`httpx` import crash** — `httpx` was imported at runtime (`webhook_service`) but declared only as a dev dependency, so a clean `uv sync` / CI run crashed the backend with `ModuleNotFoundError`. Moved to runtime `dependencies`.
- **Dev tools missing under `uv sync`** — `pytest`, `pytest-asyncio`, `ruff`, `mypy` lived in `[project.optional-dependencies]` (an extra), so plain `uv sync` and CI (`uv run pytest`) skipped them. Moved all dev tools to `[dependency-groups].dev`, which uv installs by default.
- **E2E false skips on 429** — `isBackendUp()` treated a `429` (rate limit) response as "backend down", silently skipping backend-dependent tests. It now accepts `429` as alive.
- **Hardcoded `localhost:5173` in specs** — `phase4-qa` / `phase7-qa` specs hit the wrong app; replaced with baseURL-relative paths.

### Changed
- Backend tests: 600 → **609 passing** (88% coverage).
- Frontend unit tests: 369 → **376 passing**; E2E **48 passing** (CI 1-worker, fully green).
- API surface documented as **49 endpoints** (added calendar 3 + webhooks 4 to the README count).
- Version bumped to **0.1.1** (`backend/pyproject.toml`, `frontend/package.json`).

---

## KR v0.1.1 — 마크다운 펜스 수정 + E2E 안정화 + 의존성 정리

> 릴리스 날짜: 2026-06-01

### 추가
- **`strip_wrapping_code_fence` 유틸** — 백엔드(`app/utils/markdown.py`)와 프론트엔드(`components/editor/strip-fence.ts`)에 글 전체를 감싼 바깥 ` ```markdown ` 펜스만 제거하고 본문 내 정상 코드블록(` ```bash ` 등)은 유지하는 헬퍼 추가. 신규 단위 테스트 14건(백엔드 7 + 프론트 7).
- **Rate limit 제외 경로** — `RateLimiterMiddleware`가 모니터링 엔드포인트(`/api/v1/health*`)를 제외해 생존 확인이 429를 반환하지 않도록 함. 신규 테스트 2건.
- **`E2E_PORT` / `E2E_HOST` 환경변수 지원** — `playwright.config.ts`가 대상 포트를 환경변수로 받고 strictPort 적용. 5173을 다른 앱이 점유해도 테스트가 깨지지 않음.
- **`dismissModalIfPresent` E2E 헬퍼** — 복원된 Gate 모달의 scrim이 사이드바 클릭을 가로채는 문제를 방지.

### 수정
- **```markdown 펜스 오염** — Generator(Claude)가 글 전체를 ` ```markdown ... ``` ` 펜스로 감싸 반환해 렌더러가 본문 전체를 하나의 코드블록으로 표시하던 문제. 생성 단계(`SectionWriter`, `s4_generator`)에서 제거하고, Generator 프롬프트로 예방하며, 렌더링 단계(`MarkdownRenderer`)에서 한 번 더 방어.
- **`httpx` import 크래시** — `httpx`가 런타임(`webhook_service`)에서 import되는데 dev 의존성으로만 선언돼, 깨끗한 `uv sync`/CI에서 `ModuleNotFoundError`로 백엔드가 죽던 문제. 런타임 `dependencies`로 이동.
- **`uv sync` 시 dev 도구 누락** — `pytest`, `pytest-asyncio`, `ruff`, `mypy`가 `[project.optional-dependencies]`(extra)에 있어 일반 `uv sync`와 CI(`uv run pytest`)에서 설치되지 않던 문제. uv가 기본 설치하는 `[dependency-groups].dev`로 이전.
- **429에 의한 E2E 오탐 skip** — `isBackendUp()`이 `429`(rate limit)를 "백엔드 다운"으로 오판해 백엔드 의존 테스트를 조용히 skip하던 문제. `429`도 "살아있음"으로 처리.
- **spec 내 `localhost:5173` 하드코딩** — `phase4-qa` / `phase7-qa`가 엉뚱한 앱을 호출하던 문제. baseURL 상대경로로 교체.

### 변경
- 백엔드 테스트: 600 → **609건 통과** (커버리지 88%).
- 프론트엔드 유닛 테스트: 369 → **376건 통과**, E2E **48건 통과** (CI 1-worker, 전부 green).
- API 표면을 **49개 엔드포인트**로 문서화 (README에 calendar 3 + webhooks 4 반영).
- 버전 **0.1.1**로 상향 (`backend/pyproject.toml`, `frontend/package.json`).

---

## EN v0.1.0 — Initial MVP Release: 6-Stage Pipeline + Web Platform

> Release date: 2026-05-26

### Added
- **6-Stage automation pipeline** — Router → Researcher → Outliner → Generator → Validator → Publisher, with two human review gates (Gate 1 outline, Gate 2 final).
- **3-pane web workspace** — React 19 + Vite 6 + Zustand + Tailwind 4. Launcher, live pipeline panel, editor, validation/sources/history tabs, Gate modals, PublishKit.
- **Real-time SSE streaming** — pipeline progress streamed to the browser, with per-section "writing → done" progress during Generation.
- **4 parallel Librarian subagents** — official docs / GitHub / English blogs / Korean blogs research via Claude CLI WebSearch & WebFetch.
- **Validator with 30 checks** — STYLE.md format + SEO/AEO/GEO + Oracle semantic critique, with up to 2 reflection retries.
- **9 blog formats** — Concept, Tutorial, Comparison, Troubleshooting, Architecture, Review, Trend, Case Study, Best Practices, with auto-recommendation.
- **$0 cost design** — runs on a Claude Max subscription only; no external LLM / image / search APIs. Mermaid CLI for diagrams.
- **Infrastructure** — Docker Compose, GitHub Actions CI (3-job), Alembic migrations, SQLite runtime store, rate limiting, graceful shutdown.

### Fixed
- 6 P0 stability bugs (Phase 1 hardening).
- SQLite `database is locked` resolved via WAL mode.
- PublishKit image URL double-prefix and automatic HTML conversion.
- Claude CLI subprocess NDJSON parsing (`--verbose` flag).

### Changed
- Test suite established: pytest (600) + Vitest (369) + Playwright, 88% backend coverage.
- README fully revamped (banner, demo GIF, screenshots, docs).

---

## KR v0.1.0 — 최초 MVP 릴리스: 6단계 파이프라인 + 웹 플랫폼

> 릴리스 날짜: 2026-05-26

### 추가
- **6단계 자동화 파이프라인** — Router → Researcher → Outliner → Generator → Validator → Publisher, 사람이 검수하는 두 개의 게이트(Gate 1 아웃라인, Gate 2 최종) 포함.
- **3-pane 웹 워크스페이스** — React 19 + Vite 6 + Zustand + Tailwind 4. Launcher, 실시간 파이프라인 패널, 에디터, 검증/자료/히스토리 탭, Gate 모달, PublishKit.
- **실시간 SSE 스트리밍** — 파이프라인 진행 상황을 브라우저로 스트리밍, Generator 단계에서 섹션별 "작성 중 → 완료" 진행률 표시.
- **4개 병렬 Librarian 서브에이전트** — 공식문서 / GitHub / 영문블로그 / 한글블로그를 Claude CLI WebSearch·WebFetch로 자료조사.
- **30항목 Validator** — STYLE.md 양식 + SEO/AEO/GEO + Oracle 의미 비평, 최대 2회 reflection 재작성.
- **9가지 블로그 포맷** — Concept, Tutorial, Comparison, Troubleshooting, Architecture, Review, Trend, Case Study, Best Practices, 자동 추천 지원.
- **비용 $0 설계** — Claude Max 구독만으로 동작, 외부 LLM/이미지/검색 API 미사용. 다이어그램은 Mermaid CLI.
- **인프라** — Docker Compose, GitHub Actions CI(3-job), Alembic 마이그레이션, SQLite 런타임 저장, rate limiting, graceful shutdown.

### 수정
- P0 안정성 버그 6건 수정 (Phase 1 안정화).
- SQLite `database is locked` 오류를 WAL 모드로 해결.
- PublishKit 이미지 URL 이중 prefix 및 HTML 자동 변환 수정.
- Claude CLI subprocess NDJSON 파싱(`--verbose` 플래그) 수정.

### 변경
- 테스트 스위트 구축: pytest(600) + Vitest(369) + Playwright, 백엔드 커버리지 88%.
- README 전면 개편 (배너, 데모 GIF, 스크린샷, 문서).
