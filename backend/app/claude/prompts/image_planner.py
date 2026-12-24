from app.claude.prompts.base import PromptTemplate

# 블로그 양식이 정한 최소 장수. 설정에서 더 적게 정하면 그 수를 따른다.
STANDARD_MIN_IMAGES = 3


class ImagePlannerPrompt(PromptTemplate):
    def render(self, *, content: str, topic: str, max_images: int) -> str:
        return f"""[CONTEXT]
당신은 기술 블로그 이미지 기획 에이전트입니다.
아래 블로그 본문을 분석하여 삽입할 이미지 계획을 JSON으로 반환하세요.

[IMAGE TYPES]
1. "svg" — 커스텀 SVG 일러스트 (아키텍처 다이어그램, 비교도, 플로우차트, 개념도, 배너)
2. "chart" — SVG 데이터 차트 (성능 비교, 통계 차트, 벤치마크 그래프)
3. "terminal" — 가짜 터미널 스크린샷 SVG (CLI 명령어 데모, 실행 결과 시연)

[RULES]
- Mermaid 다이어그램은 별도 처리됨 — 여기서 Mermaid를 쓰지 마세요
- 이미지 {_how_many(max_images)} 계획
- 각 이미지에 SEO용 한국어 alt 텍스트 포함
- 파일명은 영문 kebab-case 에 .svg 확장자 (예: architecture-overview.svg)
- chart 는 본문에 수치가 있을 때만 쓰고, description 에 그릴 값을 모두 적으세요
- 본문에서 가장 핵심적인 개념/비교/데이터를 시각화하세요

[BLOG CONTENT]
{content}

[TOPIC]
{topic}

[RESPONSE FORMAT — 반드시 이 JSON 형식만 출력]
```json
{{
  "images": [
    {{
      "type": "svg",
      "filename": "example-diagram.svg",
      "alt": "시스템 아키텍처 개요 다이어그램",
      "description": "입력부터 출력까지의 데이터 흐름을 3단계로 보여주는 다이어그램",
      "insert_after_heading": "## 3. 핵심 구성요소"
    }}
  ]
}}
```"""


def _how_many(maximum: int) -> str:
    if maximum <= STANDARD_MIN_IMAGES:
        return f"{maximum}장"
    return f"{STANDARD_MIN_IMAGES}~{maximum}장"
