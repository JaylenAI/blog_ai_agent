---
tags:
  - project/blog-ai-agent
  - vault/home
  - phase/all
date: 2026-05-20
created: 2026-05-20
updated: 2026-12-24
aliases:
  - Blog AI Agent Home
  - blog_ai_agent
  - 🏠 Vault Home
status: active
related:
  - "[[README]]"
  - "[[08-milestones]]"
  - "[[style-guide/blog-style]]"
---

# 🏠 Blog AI Agent — Vault Home

> 옵시디언 vault 진입점. GitHub README는 [`../README.md`](../README.md), 문서 인덱스는 [`README.md`](README.md).

---

## 🎯 한 문장 정의

**웹 브라우저에서 "X 블로그 만들어줘" 한 줄 → [AI의 정석] 양식 글 · 다이어그램 · 대표 그림을 만들고 Tistory 에 붙여 넣을 준비까지. Claude 구독만 사용, 편당 $0.**

[[00-elevator-pitch|→ 자세한 엘리베이터 피치]]

---

## 🗺️ 문서 그래프

```mermaid
graph LR
    H[🏠 _index] --> WHY & HOW & BUILD & STD
    subgraph WHY[왜]
        P0[00-elevator-pitch] --- P1[01-problem-statement] --- P2[02-benchmark]
    end
    subgraph HOW[어떻게]
        P3[03-team-and-roles] --- P4[04-requirements] --- P5[05-architecture] --- P6[06-ux-design]
    end
    subgraph BUILD[만들기]
        P7[07-project-setup] --- P8[08-milestones] --- P9[09-manual-test-scenarios]
    end
    subgraph STD[표준]
        SG[style-guide/blog-style]
    end
```

---

## 📑 핵심 문서 바로가기

### 🔥 처음 보는 사람을 위한 순서

1. [[00-elevator-pitch|🎯 한 줄 피치]]
2. [[01-problem-statement|❓ 왜 만드는가]]
3. [[05-architecture/README|🏗️ 시스템 설계 개요]]
4. [[style-guide/blog-style|✍️ 양식 표준 (가장 중요)]]
5. [[08-milestones|🗺️ 현재 진행 상황]]

### 🔨 구현하면서 자주 참조할 것

- [[CURRENT_STATUS|지금 되는 것과 안 되는 것]]
- [[style-guide/blog-style|블로그 양식 (STYLE.md)]]
- [[05-architecture/pipeline-stages|6단계 파이프라인 상세]]
- [[07-project-setup|띄우고 고치는 방법]]

---

## 🏷️ 태그 구조 (옵시디언 검색용)

```
#project/blog-ai-agent     ← 이 프로젝트 모든 문서
#phase/0 ~ phase/9         ← Phase 별
#vault/home                ← 이 _index
#docs/index                ← README 류
#style-guide               ← 양식 관련
#status/active             ← 현재 유효
#status/draft              ← 작성 중
#status/archived           ← 보관
```

---

## 🔄 현재 상태

[[CURRENT_STATUS]] 에 적는다. 여기에는 옮겨 적지 않는다.

---

## 🔗 외부 링크

- 🏠 [GitHub: JaylenAI/blog_ai_agent](https://github.com/JaylenAI/blog_ai_agent)
- 📝 [운영 블로그: jaylenhan.tistory.com](https://jaylenhan.tistory.com)
- 👤 [GitHub @JaylenHan](https://github.com/JaylenHan)
- 💼 [LinkedIn](https://www.linkedin.com/in/%EC%8A%B9%ED%97%8C-%ED%95%9C-a450792a3/)
- 📖 [Anthropic Skills 공식 문서](https://docs.anthropic.com/en/docs/agent-sdk/skills)

---

> 💡 **이 vault의 사용법**: 옵시디언으로 이 폴더(`docs/`)를 vault로 열면 그래프 뷰에서 문서의 연결을 볼 수 있다. 변경할 때마다 frontmatter의 `updated:` 갱신을 잊지 말 것.
