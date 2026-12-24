# AGENTS.md — 에이전트 운용 가이드

> 이 앱이 Claude 를 어떻게 부르는지 정리한다. 자세한 구조는 [`docs/05-architecture/`](docs/05-architecture/README.md) 에 있다.
> 이 저장소를 고치는 작업 규칙은 [`CLAUDE.md`](CLAUDE.md) 에 있다.

---

## 1. 개요

```
브라우저  ↔ REST · SSE ↔  FastAPI  → subprocess →  Claude Code CLI (구독 로그인)
```

- API 키를 쓰지 않는다. CLI 에 로그인된 구독으로 돈다
- 여러 에이전트를 묶는 틀을 두지 않는다. 단계마다 서버가 CLI 를 한 번씩 부르고, 순서와 저장은 파이썬이 맡는다

## 2. 단계와 호출

| 단계 | 부르는 것 | 프롬프트 (`backend/app/claude/prompts/`) | 도구 |
|------|------|------|------|
| Router | 1번 | `router.py` | 없음 |
| Researcher | 조사원 넷이 동시에 | `researcher.py` | WebSearch, WebFetch |
| Outliner | 1번 | `outliner.py` | 없음 |
| **Gate 1** | 사람 | - | - |
| Generator | 섹션마다 1번, 그림 계획 1번, 그림마다 1번 | `generator.py`, `image_planner.py`, `image_generator.py` | 없음 |
| Validator | 평가 1번, 긴 글은 오라클 1번, 고칠 섹션마다 1번 | `validator.py`, `oracle.py`, `rewriter.py` | 없음 |
| **Gate 2** | 사람 | - | - |
| Publisher | 부르지 않는다 | - | - |

## 3. 자료 조사원

| 조사원 | 찾는 곳 | 구현 |
|------|------|------|
| 공식 문서 | 공식 가이드 · 논문 · 표준 문서 | `librarian_official.py` |
| GitHub | 구현 프로젝트와 예제 코드 | `librarian_github.py` |
| 영문 블로그 | 해외 기술 블로그 | `librarian_blog_en.py` |
| 국내 블로그 | 한국어 기술 블로그 | `librarian_blog_kr.py` |

갈래를 더하려면 `pipeline/sources.py` 에 이름을 적고 `pipeline/subagents/` 에 조사원을 만든다.

## 4. CLI 를 부르는 규칙

`backend/app/claude/client.py` 와 `process.py` 만 CLI 를 부른다.

- `claude -p --output-format stream-json --safe-mode --no-session-persistence --tools "<쓸 도구>"`
- 프롬프트는 표준 입력으로 보낸다. 긴 글도 잘리지 않고 프로세스 목록에 남지 않는다
- `--safe-mode` 로 개인 지침 · 훅 · MCP 를 불러오지 않는다
- 바깥 글을 읽는 단계 말고는 도구를 주지 않는다
- 서버 전체에서 한꺼번에 최대 4개(`MAX_CLAUDE_PROCESSES`). 취소하면 자식까지 거둔다
- 잠깐의 실패만 다시 부른다. 로그인 · 사용량 한도는 바로 멈추고 이유를 말한다

## 5. 자동 고쳐 쓰기

통과율이 기준보다 낮으면 걸린 섹션만 최대 2번 고쳐 쓴다. 나아지지 않으면 원문을 두고 최종 검수에 알린다. 자세한 것은 [`validator-design.md`](docs/05-architecture/validator-design.md).

## 6. 절대 규칙

1. **유료 외부 API 를 쓰지 않는다** — 구독과 무료 도구만
2. **모델의 답을 그대로 쓰지 않는다** — 형식을 확인하고, SVG 와 HTML 은 허용한 것만 남긴다
3. **카카오 · Tistory 로그인을 자동화하지 않는다** — 올리는 일은 사람이 한다
4. **검증 결과를 숨기지 않는다** — 평가하지 못한 것도 항목으로 보여 준다
5. **Gate 2 는 자동으로 지나가지 않는다** — 게시는 사람이 정한다
