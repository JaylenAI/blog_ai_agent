from __future__ import annotations

from abc import ABC, abstractmethod
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.formats.schema import FormatSpec, LengthPlan


class PromptTemplate(ABC):
    @abstractmethod
    def render(self, **kwargs: str) -> str: ...

    def _format_block(
        self, format_spec: FormatSpec | None, plan: LengthPlan | None = None
    ) -> str:
        if not format_spec:
            return ""
        plan = plan or format_spec.plan()

        sections = ", ".join(format_spec.structure.required_sections)

        return f"""
[FORMAT: {format_spec.name} ({format_spec.id})]
{format_spec.prompt_instructions}

[STRUCTURE RULES — {format_spec.name}]
- 필수 섹션: {sections}
- 섹션 수: {plan.sections.min}~{plan.sections.max}개
- 전체 분량: {plan.chars[0]:,}~{plan.chars[1]:,}자
- 서두 스타일: {format_spec.structure.intro_style}
- 마무리 스타일: {format_spec.structure.closing_style}
- 표(HTML <table>): 최소 {format_spec.elements.tables_min}개
- 코드 블록: {format_spec.elements.code_blocks[0]}~{format_spec.elements.code_blocks[1]}개
"""
