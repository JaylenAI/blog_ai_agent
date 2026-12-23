from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from pydantic import BaseModel

from app.models.validation import Validation, ValidationCategory
from app.pipeline.validation_items import CheckItem, summarize


class ValidationResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    category: ValidationCategory
    item: str
    passed: bool
    score: float
    message: str
    # 고칠 섹션의 번호(1부터). 비어 있으면 글 전체의 문제다.
    sections: list[int] = []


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


class RevisionSummary(BaseModel):
    """최종 검수에서 사람이 적은 요청을 반영한 기록."""

    request: str
    # 바뀐 섹션의 번호(1부터)
    sections: list[int] = []
    # 고친 글에 맞춰 다시 그린 그림의 수
    figures: int = 0
    # 원문을 그대로 둔 곳이 있다면 그 이유
    kept_reason: str = ""


class ValidationReport(BaseModel):
    validations: list[ValidationResponse]
    summary: ValidationSummary
    # 스스로 고쳐 쓰지 않았으면 null
    rewrite: RewriteSummary | None = None
    # 사람이 고쳐 달라고 하지 않았으면 null
    revision: RevisionSummary | None = None
    # 검증한 뒤에 본문이 바뀌었는지
    outdated: bool = False

    @classmethod
    def from_rows(
        cls,
        rows: Sequence[Validation],
        *,
        rewrite: dict[str, Any] | None = None,
        revision: dict[str, Any] | None = None,
        outdated: bool = False,
    ) -> ValidationReport:
        items = [ValidationResponse.model_validate(row) for row in rows]
        return cls(
            validations=items,
            summary=ValidationSummary(
                **summarize(
                    CheckItem(
                        category=row.category,
                        item=row.item,
                        passed=row.passed,
                        score=row.score,
                        message=row.message,
                    )
                    for row in rows
                )
            ),
            rewrite=RewriteSummary.model_validate(rewrite) if rewrite else None,
            revision=RevisionSummary.model_validate(revision) if revision else None,
            outdated=outdated,
        )
