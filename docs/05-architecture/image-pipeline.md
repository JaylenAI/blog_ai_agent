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
  - 이미지 파이프라인
  - Image Pipeline
status: active
related:
  - "[[README]]"
  - "[[pipeline-stages]]"
---

# 그림 만들기

> 구현: `backend/app/images/`, `frontend/src/services/diagrams/`, `frontend/src/services/publish/`

---

## 세 가지 그림

| 그림 | 만드는 방법 | 필요한 것 | 없으면 |
|------|------|------|------|
| 본문 그림 | Claude 가 SVG 를 답하고 서버가 검사해 저장 | - | - |
| 다이어그램 | 본문의 ` ```mermaid ` 코드 | mermaid-cli + Chrome | 발행 화면에서 브라우저가 그린다 |
| 대표 그림 | HTML 을 Chrome 으로 찍는다 | Chrome | 대표 그림만 빠진다 |

색과 크기는 `config.py` 의 `diagram_*` 가 갖고, 서버와 브라우저가 같은 값을 쓴다. 어느 쪽에서 그려도 같은 그림이 나온다.

## 본문 그림

1. 완성된 본문을 읽고 어디에 무엇을 그릴지 정한다 (`image_plan.json`, 기본 최대 4장)
2. 그림마다 SVG 를 받는다. 모델에는 도구를 주지 않는다
3. `svg_sanitizer` 가 그리는 데 필요한 태그와 속성만 남긴다. 스크립트 · 외부 주소 · 애니메이션을 지우고, 문법이 깨진 그림은 실패로 본다
4. 파일 이름은 영문 소문자 · 숫자 · `-` 로 서버가 정한다
5. 정한 제목 아래 첫 문단 뒤에 넣는다. 코드 블록 안이나 다른 절에는 넣지 않는다

그림 주소는 `Content-Security-Policy: sandbox` 와 함께 내보낸다.

## 다이어그램

```mermaid
flowchart LR
    A["본문의 mermaid 코드"] --> B{"서버에 mermaid-cli 가 있나"}
    B -->|예| C["mmdc 로 SVG"] --> D["Chrome 으로 PNG<br/>너비 1200px"]
    B -->|아니요| E["브라우저가 PNG 로 그려 서버에 올린다"]
    D --> F["drawings/&lt;내용 지문&gt;.png"]
    E --> F
```

- 파일 이름을 코드 내용으로 정한다. 글을 고치면 이름이 달라져 옛 그림이 섞이지 않는다
- 여백과 배율에 한도를 둬 작은 다이어그램이 지나치게 커지지 않는다. 본문 폭에서 그림 속 글자가 본문 글자와 비슷하게 보인다
- mermaid-cli 는 11 · 12 판에서 확인했다. 화면이 쓰는 mermaid 와 같은 11 판이면 모양이 똑같다

## 대표 그림

분류 · 제목 · 주제 · 필자를 HTML 틀에 넣어 찍는다. 최종 검수에서 제목이나 분류를 고치면 다시 그린다. 적을 내용이 그대로면 그리지 않는다.

---

## 🔗 관련 문서

- [[pipeline-stages|단계 상세]]
- [[publishing-strategy|발행할 때 그림을 옮기는 방법]]
