from __future__ import annotations

from collections.abc import Sequence

from pydantic import BaseModel

from app.models.validation import Validation, ValidationCategory
from app.pipeline.validation_items import summarize


class ValidationResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    category: ValidationCategory
    item: str
    passed: bool
    score: float
    message: str


class ValidationSummary(BaseModel):
    total: int
    passed: int
    failed: int
    score: float
    by_category: dict[str, dict[str, int]]


class RewriteSummary(BaseModel):
    """기준에 못 미친 본문을 스스로 고쳐 쓴 기록."""

    attempts: int
    score_before: float
    score_after: float
    # 바뀐 섹션의 번호(1부터)
    sections: list[int]
    # 원문을 그대로 두었다면 그 이유
    kept_reason: str = ""


class ValidationReport(BaseModel):
    validations: list[ValidationResponse]
    summary: ValidationSummary
    # 고쳐 쓰지 않았으면 null
    rewrite: RewriteSummary | None = None

    @classmethod
    def from_rows(
        cls, rows: Sequence[Validation], rewrite: RewriteSummary | None = None
    ) -> ValidationReport:
        items = [ValidationResponse.model_validate(row) for row in rows]
        return cls(
            validations=items,
            summary=ValidationSummary(**summarize([item.model_dump() for item in items])),
            rewrite=rewrite,
        )
