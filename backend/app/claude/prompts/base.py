from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.formats.schema import FormatSpec, LengthPlan
    from app.schemas.settings import BrandPersona


# 검증이 재는 방식과 같다. app.utils.markdown.reading_length
LENGTH_NOTE = "글자 수에 코드, 표 태그, 그림, 링크 주소는 넣지 않습니다"
# 자료에 없는 측정값이나 경험을 요구받으면 빈칸을 남기는 일이 있다.
FINISHED_NOTE = (
    "그대로 게시할 글입니다. HTML 주석, TODO, 나중에 채울 빈칸을 남기지 않습니다. "
    "모르는 값이나 겪지 않은 경험은 쓰지 않습니다"
)


class PromptTemplate:
    """여러 프롬프트가 함께 쓰는 토막. 받는 값은 프롬프트마다 달라 render 는 저마다 정한다."""

    def _format_block(self, format_spec: FormatSpec, plan: LengthPlan) -> str:
        sections = ", ".join(format_spec.structure.required_sections)

        return f"""
[FORMAT: {format_spec.name} ({format_spec.id})]
{format_spec.prompt_instructions}

[STRUCTURE RULES — {format_spec.name}]
- 필수 섹션: {sections}
- 섹션 수: {plan.sections.min}~{plan.sections.max}개
- 전체 분량: {plan.chars[0]:,}~{plan.chars[1]:,}자. {LENGTH_NOTE}
- 서두 스타일: {format_spec.structure.intro_style}
- 마무리 스타일: {format_spec.structure.closing_style}
- 표(HTML <table>): 최소 {format_spec.elements.tables_min}개
- 코드 블록: {format_spec.elements.code_blocks[0]}~{format_spec.elements.code_blocks[1]}개
"""

    def _persona_block(self, persona: BrandPersona | None) -> str:
        if persona is None:
            return ""
        emoji = "필요한 곳에만 사용" if persona.emoji_usage else "본문에 사용하지 않음"
        return f"""
[AUTHOR PERSONA — STYLE RULES 와 어긋나면 STYLE RULES 를 따릅니다]
- 필자: {persona.name} ({persona.writing_style}), 1인칭은 "{persona.first_person}"
- 말투: {persona.tone}
- 독자: {persona.target_audience}
- 용어 수준: {persona.vocabulary_level}
- 이모지: {emoji}
"""
