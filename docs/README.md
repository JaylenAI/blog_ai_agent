---
tags:
  - project/blog-ai-agent
  - docs/index
  - phase/all
date: 2026-05-20
created: 2026-05-20
updated: 2026-12-24
aliases:
  - 문서 인덱스
  - Documentation Index
status: active
---

# 📚 Blog AI Agent — Documentation Index

> 이 디렉토리는 [Blog AI Agent](../README.md) 프로젝트의 모든 기획/설계/운영 문서를 담는다. 
> 옵시디언 vault로도 열린다.

---

## 🗺️ Phase별 문서 매트릭스

| # | 문서 | Phase | 상태 | 우선순위 |
|---|------|-------|------|---------|
| 00 | [00-elevator-pitch.md](00-elevator-pitch.md) | Phase 0 — 아이디어 발굴 + 5기준 평가 | ✅ 완료 | 🔥 |
| 01 | [01-problem-statement.md](01-problem-statement.md) | Phase 1 — 문제 정의 | ✅ 완료 | 🔥 |
| 02 | [02-benchmark.md](02-benchmark.md) | Phase 2 — 시장 조사 / 벤치마크 / SWOT | ✅ 완료 | 🔥 |
| 03 | [03-team-and-roles.md](03-team-and-roles.md) | Phase 3 — 팀 빌딩 (1인 운영) | ✅ 완료 | 🟡 |
| 04 | [04-requirements.md](04-requirements.md) | Phase 4 — MoSCoW 요구사항 + 시나리오 | ✅ 완료 | 🔥 |
| 05 | [05-architecture/](05-architecture/) | Phase 5 — 시스템 설계 (7개 하위 문서) | ✅ 완료 | 🔥 |
| 06 | [06-ux-design.md](06-ux-design.md) | Phase 6 — UX/UI 설계 (3-pane 워크스페이스) | ✅ 완료 | 🟡 |
| 07 | [07-project-setup.md](07-project-setup.md) | Phase 7 — Git/UV/환경 셋업 | ✅ 완료 | 🔥 |
| 08 | [08-milestones.md](08-milestones.md) | Phase 8 — 마일스톤 + Gantt | ✅ 완료 | 🔥 |
| 09 | [09-manual-test-scenarios.md](09-manual-test-scenarios.md) | Phase 9 — 사람이 직접 확인하는 순서 | ✅ 완료 | 🟡 |
| - | [CURRENT_STATUS.md](CURRENT_STATUS.md) | 지금 되는 것과 안 되는 것 | 늘 최신 | 🔥 |

00 ~ 04, 06, 08 은 2026년 5월의 기획 기록이다. 05, 07, 09 와 CURRENT_STATUS 는 지금 코드에 맞춰 둔다.

**범례**: 🔥 필수 / 🟡 중요


---

## 🧭 카테고리별 문서

문서를 세 갈래로 묶으면 다음과 같다.

### 🤔 WHY — 왜 만드는가?
- [[00-elevator-pitch]] · 한 줄 정의 + 5기준 점수표
- [[01-problem-statement]] · As-Is / Pain / To-Be
- [[02-benchmark]] · 경쟁 분석 + SWOT + 차별점

### 🏗️ HOW — 어떻게 만드는가?
- [[03-team-and-roles]] · 역할 분담 (1인이지만 모자 분리)
- [[04-requirements]] · MoSCoW + 비기능 + 사용자 시나리오
- [[05-architecture/README|05-architecture]] · 시스템 설계 (7개 하위)
- [[06-ux-design]] · 화면 설계

### 🔨 BUILD — 어떻게 짓는가?
- [[07-project-setup]] · 띄우고 고치는 방법
- [[08-milestones]] · 마일스톤
- [[09-manual-test-scenarios]] · 직접 확인하는 순서

---

## 📐 표준

| 문서 | 내용 |
|------|------|
| [style-guide/blog-style.md](style-guide/blog-style.md) | 블로그 양식 표준. SEO · AEO · GEO 규칙을 함께 담는다. 검증의 기준 |
| [blog-published/](blog-published/) | 이 양식으로 쓴 글 |

---

## 🌐 옵시디언 vault로 사용하는 법

### 1. Import 방법

```
옵시디언 → "Open another vault" → "Open folder as vault"
경로: <저장소>/docs/
```

### 2. 진입점

[`_index.md`](_index.md) 가 vault의 홈. 옵시디언 그래프 뷰에서 가장 큰 노드.

### 3. 위키링크 동작

모든 문서에 다음 형태로 링크:
```markdown
[[00-elevator-pitch|🎯 엘리베이터 피치]]
[[05-architecture/README|시스템 개요]]
```

### 4. 태그 규칙 (사용자 글로벌 컨벤션 준수)

```yaml
tags:
  - project/blog-ai-agent     # 항상
  - phase/0 ~ phase/9         # 해당 Phase
  - docs/{type}               # docs 분류
  - style-guide               # 양식 관련 시
```

### 5. YAML frontmatter 표준

모든 `.md` 파일 상단에:
```yaml
---
tags: [...]
date: YYYY-MM-DD
created: YYYY-MM-DD
updated: YYYY-MM-DD
aliases:
  - 한국어 별칭
status: active | draft | archived
related:
  - "[[...]]"
---
```

---

## 🔍 빠른 검색

| 찾는 것 | 가장 빠른 경로 |
|--------|------------|
| 양식 한 줄 규칙 | [style-guide/blog-style.md](style-guide/blog-style.md) |
| 6 Stage 파이프라인 | [05-architecture/pipeline-stages.md](05-architecture/pipeline-stages.md) |
| 시스템 설계 개요 | [05-architecture/README.md](05-architecture/README.md) |
| 다음 작업은? | [08-milestones.md](08-milestones.md) |
| 프로젝트 진입점 | [../README.md](../README.md) |

---

## 🛠️ 문서 작성 표준

이 docs/ 안의 모든 문서는 다음을 따른다:

1. **YAML frontmatter 필수** (옵시디언 호환)
2. **H1 = 문서 제목** (한 개만)
3. **부록 E의 Phase 표제 양식 따름** (`💡 ... ⚠️ ...` 박스 사용)
4. **Mermaid 다이어그램은 인라인** (별도 이미지 X — 버전 관리 어려움)
5. **위키링크 우선** (절대 경로 링크보다 `[[...]]` 형태)
6. **변경 시 `updated` 필드 갱신**
7. **상태 변경 시 `status` 필드 갱신** (`draft` → `active` → `archived`)
