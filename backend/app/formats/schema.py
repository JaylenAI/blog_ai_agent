from __future__ import annotations

from pydantic import BaseModel, Field

from app.models.article import ArticleLength

# 스타일 가이드의 분량 표: 표준 7~9개, 장문 9~11개.
LONG_EXTRA_SECTIONS = 2


class RangeSpec(BaseModel):
    min: int = 0
    max: int = 99


class LengthPlan(BaseModel):
    """고른 길이에 맞는 분량. 프롬프트와 검증이 같은 값을 쓴다."""

    chars: tuple[int, int]
    sections: RangeSpec


class CharCountSpec(BaseModel):
    standard: tuple[int, int] = (6000, 8000)
    long: tuple[int, int] = (10000, 13000)


class StructureSpec(BaseModel):
    intro_style: str = ""
    closing_style: str = ""
    required_sections: list[str] = Field(default_factory=list)
    optional_sections: list[str] = Field(default_factory=list)
    section_count: RangeSpec = Field(default_factory=lambda: RangeSpec(min=7, max=9))
    char_count: CharCountSpec = Field(default_factory=CharCountSpec)


class ElementSpec(BaseModel):
    tables_min: int = 1
    code_blocks: tuple[int, int] = (2, 5)
    diagram_types: list[str] = Field(default_factory=list)
    expected_images: tuple[int, int] = (2, 4)
    use_metaphors: bool = False
    use_callout_boxes: bool = True


class ValidationSpec(BaseModel):
    intro_keywords: list[str] = Field(default_factory=lambda: ["들어가며"])
    closing_keywords: list[str] = Field(default_factory=lambda: ["마치며"])
    forbidden_sections: list[str] = Field(
        default_factory=lambda: ["FAQ", "참고 자료", "References"]
    )


class SeoSpec(BaseModel):
    title_max_chars: int = 60
    tags_count: int = 10
    title_patterns: list[str] = Field(default_factory=list)


class FormatSpec(BaseModel):
    id: str
    name: str
    name_en: str = ""
    description: str = ""
    icon: str = ""
    # 새 글 화면에서 눌러 쓸 수 있는 주제. 비우면 보여 주지 않는다.
    example_topic: str = ""
    structure: StructureSpec = Field(default_factory=StructureSpec)
    elements: ElementSpec = Field(default_factory=ElementSpec)
    validation: ValidationSpec = Field(default_factory=ValidationSpec)
    seo: SeoSpec = Field(default_factory=SeoSpec)
    prompt_instructions: str = ""
    router_signals: list[str] = Field(default_factory=list)

    @classmethod
    def fallback(cls) -> FormatSpec:
        """형식이 정해지지 않았을 때 쓰는 스타일 가이드 기본 분량."""
        return cls(id="", name="")

    def plan(self, length: str = ArticleLength.STANDARD) -> LengthPlan:
        chars, sections = self.structure.char_count, self.structure.section_count
        if length == ArticleLength.LONG:
            return LengthPlan(
                chars=chars.long,
                sections=RangeSpec(
                    min=sections.min + LONG_EXTRA_SECTIONS, max=sections.max + LONG_EXTRA_SECTIONS
                ),
            )
        return LengthPlan(chars=chars.standard, sections=sections)


class FormatSummary(BaseModel):
    id: str
    name: str
    name_en: str
    description: str
    icon: str
    example_topic: str
    plans: dict[ArticleLength, LengthPlan]


class FormatSuggestion(BaseModel):
    format_id: str
    name: str
    icon: str
    confidence: float
    reason: str
