from __future__ import annotations

import enum
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, Enum, Float, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.pipeline_run import PipelineRun


ITEM_MAX_LENGTH = 200


class ValidationCategory(enum.StrEnum):
    STYLE = "style"
    SEO = "seo"
    AEO = "aeo"
    GEO = "geo"


class Validation(TimestampMixin, Base):
    __tablename__ = "validations"
    __table_args__ = (Index("ix_validations_pipeline_run_id", "pipeline_run_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    pipeline_run_id: Mapped[int] = mapped_column(ForeignKey("pipeline_runs.id"))
    category: Mapped[ValidationCategory] = mapped_column(Enum(ValidationCategory))
    item: Mapped[str] = mapped_column(String(ITEM_MAX_LENGTH))
    passed: Mapped[bool] = mapped_column(Boolean, default=False)
    score: Mapped[float] = mapped_column(Float, default=0.0)
    message: Mapped[str] = mapped_column(Text, default="")
    # 고칠 섹션의 번호(1부터). 비어 있으면 글 전체의 문제다.
    sections: Mapped[list[int]] = mapped_column(JSON, default=list, server_default="[]")

    pipeline_run: Mapped[PipelineRun] = relationship(back_populates="validations")
