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


class ValidationReport(BaseModel):
    validations: list[ValidationResponse]
    summary: ValidationSummary

    @classmethod
    def from_rows(cls, rows: Sequence[Validation]) -> ValidationReport:
        items = [ValidationResponse.model_validate(row) for row in rows]
        return cls(
            validations=items,
            summary=ValidationSummary(**summarize([item.model_dump() for item in items])),
        )
