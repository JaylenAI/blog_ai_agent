"""검사 하나의 결과."""

from __future__ import annotations

from dataclasses import dataclass

from app.formats.schema import FormatSpec, LengthPlan
from app.models.validation import ValidationCategory
from app.pipeline.validation_items import CheckItem

NO_KEYWORDS = "키워드 정보 없음"


@dataclass(frozen=True)
class CheckTarget:
    """검사할 글과 기준."""

    content: str
    sections: list[str]
    title: str
    seo_keywords: list[str]
    spec: FormatSpec
    plan: LengthPlan


@dataclass(frozen=True)
class CheckName:
    """재는 항목의 분류와 화면에 보이는 이름."""

    category: ValidationCategory
    item: str

    def result(self, passed: bool, message: str, *, score: float | None = None) -> CheckItem:
        """점수를 주지 않으면 통과는 1점, 아니면 0점이다."""
        return CheckItem(
            category=self.category.value,
            item=self.item,
            passed=passed,
            score=round(float(passed) if score is None else score, 2),
            message=message,
        )


def style(item: str) -> CheckName:
    return CheckName(ValidationCategory.STYLE, item)


def seo(item: str) -> CheckName:
    return CheckName(ValidationCategory.SEO, item)


def aeo(item: str) -> CheckName:
    return CheckName(ValidationCategory.AEO, item)


def geo(item: str) -> CheckName:
    return CheckName(ValidationCategory.GEO, item)
