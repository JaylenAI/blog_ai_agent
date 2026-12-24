from __future__ import annotations

from app.claude.prompts.base import FINISHED_NOTE, LENGTH_NOTE, PromptTemplate
from app.formats.schema import FormatSpec, LengthPlan
from app.schemas.settings import BrandPersona


def _section_length(planned_chars: int | None, total_sections: int, plan: LengthPlan) -> str:
    """아웃라인 검수에서 정한 분량. 없으면 전체를 섹션 수로 고르게 나눈다."""
    if planned_chars:
        return f"약 {planned_chars:,}자(이보다 길게 쓰지 않습니다)"
    low, high = plan.chars
    return f"{low // total_sections:,}~{high // total_sections:,}자"


class GeneratorPrompt(PromptTemplate):
    def render_section(
        self,
        *,
        topic: str,
        title: str,
        section_heading: str,
        section_key_points: str,
        section_number: int,
        total_sections: int,
        previous_sections_text: str,
        references: str,
        seo_keywords: str,
        full_outline: str,
        format_spec: FormatSpec,
        plan: LengthPlan,
        planned_chars: int | None = None,
        earlier_code: str = "",
        persona: BrandPersona | None = None,
    ) -> str:
        format_block = self._format_block(format_spec, plan)

        position = (
            "글의 도입부입니다. 독자의 관심을 끄는 문장으로 시작하세요."
            if section_number == 1
            else "글의 마무리입니다. 핵심 내용을 정리하고 독자에게 다음 단계를 제시하세요."
            if section_number == total_sections
            else "글의 중간 섹션입니다. 이전 섹션과 자연스럽게 연결하세요."
        )

        prev_text = previous_sections_text or "없음 (첫 번째 섹션)"
        code_block = (
            "[CODE IN EARLIER SECTIONS]\n"
            "독자가 앞에서 이미 작성한 코드입니다. 파일 이름, 변수 이름, 값을 이것과 맞추세요.\n"
            f"{earlier_code}\n\n"
            if earlier_code
            else ""
        )

        return f"""[CONTEXT]
당신은 기술 블로그의 한 섹션을 작성합니다.
전체 {total_sections}개 섹션 중 {section_number}번째입니다.
{position}

{format_block}

[STYLE RULES]
- 톤: 격식체 100% (~합니다, ~입니다)
- 이 섹션 분량: {_section_length(planned_chars, total_sections, plan)}. {LENGTH_NOTE}
- 표: 반드시 HTML <table> 태그 사용 (마크다운 파이프 표기 금지)
- 코드 블록: 언어 명시 (```python 등)
- 다이어그램: 필요 시 Mermaid 코드 블록
- 소제목: `### {section_number}-1. 제목` 처럼 번호를 붙입니다
- 소제목에도 어울리는 곳에 SEO 키워드나 그 변형을 넣습니다
- SEO 키워드를 자연스럽게 분포
- {FINISHED_NOTE}
{self._persona_block(persona)}
[TOPIC]
제목: {title}
주제: {topic}

[FULL OUTLINE (참고용)]
{full_outline}

[PREVIOUS SECTIONS (흐름 연결용)]
{prev_text}

{code_block}[CURRENT SECTION]
## {section_heading}
Key Points:
{section_key_points}

[REFERENCES]
{references}

[SEO KEYWORDS]
{seo_keywords}

[REQUEST]
위 섹션만 작성하세요. ## 소제목으로 시작하세요.
이전 섹션 내용을 참고하여 자연스럽게 연결하세요.
참고자료를 인용할 때는 본문에 자연스럽게 녹여주세요.

마크다운 본문만 출력하세요. JSON이나 다른 형식으로 감싸지 마세요.
전체 글을 ```markdown ... ``` 같은 코드펜스로 감싸지 마세요. 본문을 바로 시작하세요."""
