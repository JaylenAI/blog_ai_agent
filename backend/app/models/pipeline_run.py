from __future__ import annotations

import enum
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, DateTime, Enum, Float, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.article import Article
    from app.models.validation import Validation


class PipelineStage(enum.StrEnum):
    ROUTER = "router"
    RESEARCHER = "researcher"
    OUTLINER = "outliner"
    GATE_ONE = "gate_one"
    GENERATOR = "generator"
    VALIDATOR = "validator"
    GATE_TWO = "gate_two"
    PUBLISHER = "publisher"


class PipelineStatus(enum.StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class PipelineRun(TimestampMixin, Base):
    __tablename__ = "pipeline_runs"
    __table_args__ = (
        Index("ix_pipeline_runs_article_id", "article_id"),
        Index("ix_pipeline_runs_status_started_at", "status", "started_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"))
    current_stage: Mapped[PipelineStage] = mapped_column(
        Enum(PipelineStage), default=PipelineStage.ROUTER
    )
    status: Mapped[PipelineStatus] = mapped_column(
        Enum(PipelineStatus), default=PipelineStatus.PENDING
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    error_message: Mapped[str] = mapped_column(Text, default="")
    auto_gate_one: Mapped[bool] = mapped_column(default=False)
    # 사용자가 형식을 직접 골랐으면 다시 시도할 때도 Router 가 바꾸지 않는다.
    format_selected: Mapped[bool] = mapped_column(default=False)
    retry_count: Mapped[int] = mapped_column(default=0)
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    stage_durations: Mapped[dict] = mapped_column(JSON, default=dict)

    article: Mapped[Article] = relationship(back_populates="pipeline_runs")
    validations: Mapped[list[Validation]] = relationship(
        back_populates="pipeline_run",
        cascade="all, delete-orphan",
    )
