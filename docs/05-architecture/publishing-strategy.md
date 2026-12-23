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
  - 포스팅 전략
  - Publishing
  - 티스토리 자동화
status: active
related:
  - "[[README]]"
  - "[[pipeline-stages]]"
  - "[[image-pipeline]]"
---

# 발행 준비

> 구현: `backend/app/publishers/`, `backend/app/services/publish_service.py`, `frontend/src/components/publish/`

---

## 어디까지 자동인가

| 하는 일 | 누가 |
|------|------|
| HTML 변환, 다이어그램 · SVG 를 PNG 로, 메타 태그 · JSON-LD | 서버 |
| 복사하기 좋게 보여 주기, 그림 하나씩 복사 · 내려받기 | 화면 |
| Tistory 로그인, 붙여넣기, 발행 단추 | **사람** |
| 올린 글의 주소 적기 | **사람** — 적으면 「발행 완료」가 된다 |

카카오 로그인을 자동화하지 않는다. 비밀번호나 세션을 어디에도 저장하지 않는다. 브라우저로 에디터를 대신 조작하던 기능은 v0.2.0 에서 뺐다. 에디터가 바뀔 때마다 조용히 깨지고, 쓰는 화면에서는 부르지 않던 코드였다.

## 상태

```mermaid
stateDiagram-v2
    검수대기 --> 발행준비완료: 최종 검수 승인
    발행준비완료 --> 발행완료: 올린 글의 주소를 적음
    발행완료 --> 발행준비완료: 발행 기록을 지움
```

## 발행 준비 화면

| 탭 | 내용 |
|------|------|
| Markdown | 원문 |
| HTML | 붙여 넣을 HTML 과 미리보기 |
| 메타 정보 | 제목 · 설명 · 태그. 태그는 여기서 고치고 저장한다 |
| 참고자료 | 글을 쓸 때 본 자료 |
| 이미지 | 대표 그림과 본문 그림. 복사하거나 내려받는다 |

그림을 넣는 방법은 둘이다.

- **그림 포함** — 그림을 HTML 안에 담는다. 붙여 넣기 한 번으로 끝나지만 글이 커진다
- **그림 자리** — 그림이 들어갈 자리만 표시한다. 「이미지」에서 내려받아 Tistory 에 올린다

발행에 쓰는 것은 저장해 둔 파일이 아니라 **언제나 지금 본문**에서 만든다. 글을 고친 뒤 옛 HTML 을 복사하는 일이 없다.

## HTML 변환 규칙

- 허용한 태그와 속성만 남긴다. 모르는 태그는 지우지 않고 글자로 보여 준다 (`List<String>` 같은 설명이 사라지지 않게)
- 표와 콜아웃처럼 스킨이 꾸며 주지 않는 요소에는 인라인 스타일을 입힌다
- 코드 블록은 `<pre><code class="language-…">`
- 맨 위에 설명 · 키워드 · Open Graph 메타와 `BlogPosting` JSON-LD 를 넣는다

## Obsidian

설정에서 켜면 발행 준비가 끝날 때 볼트에 노트를 저장한다. 그림은 `attachments/` 로 복사한다. 내가 쓰고 그 뒤로 사람이 손대지 않은 노트만 덮어쓰고, 고친 노트가 있으면 새 노트로 저장한다.

## 웹훅

글이 끝나거나 실패하면 등록한 주소로 알린다. 받는 쪽이 느려도 글 작업은 기다리지 않는다. 사내망 주소는 `WEBHOOK_ALLOW_PRIVATE=true` 일 때만 보낸다.

---

## 🔗 관련 문서

- [[pipeline-stages|단계 상세]] · [[image-pipeline|그림 만들기]]
