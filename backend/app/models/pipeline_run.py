from __future__ import annotations

import enum
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Enum, Float, ForeignKey, Index, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UtcDateTime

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
    # 서버가 꺼져 멈췄다. 멈춘 스테이지부터 이어서 할 수 있다.
    INTERRUPTED = "interrupted"


class RunKind(enum.StrEnum):
    ARTICLE = "article"
    # 본문은 그대로 두고 검증만 다시 한다.
    VALIDATION = "validation"


# 서버가 일하고 있는 실행. 글 하나에 하나만 있을 수 있다.
BUSY_STATUSES = (PipelineStatus.PENDING, PipelineStatus.RUNNING)
# 아직 끝나지 않은 실행. 사람의 검수를 기다리는 것까지 센다.
OPEN_STATUSES = (*BUSY_STATUSES, PipelineStatus.PAUSED)


class PipelineRun(TimestampMixin, Base):
    __tablename__ = "pipeline_runs"
    __table_args__ = (
        Index("ix_pipeline_runs_article_id", "article_id"),
        Index("ix_pipeline_runs_status_started_at", "status", "started_at"),
        Index(
            "uq_pipeline_runs_busy_article",
            "article_id",
            unique=True,
            sqlite_where=text("status IN ('PENDING', 'RUNNING')"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"))
    kind: Mapped[RunKind] = mapped_column(
        Enum(RunKind), default=RunKind.ARTICLE, server_default=RunKind.ARTICLE.name
    )
    # 지금 하고 있는 스테이지. 아직 시작하지 않았으면 다음에 시작할 스테이지다.
    current_stage: Mapped[PipelineStage] = mapped_column(
        Enum(PipelineStage), default=PipelineStage.ROUTER
    )
    status: Mapped[PipelineStatus] = mapped_column(
        Enum(PipelineStatus), default=PipelineStatus.PENDING
    )
    started_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    error_message: Mapped[str] = mapped_column(Text, default="")
    # 검수에서 돌려보내며 적은 수정 요청
    feedback: Mapped[str] = mapped_column(Text, default="", server_default="")
    # 그 요청이 가리키는 섹션의 번호(1부터). 비어 있으면 글 전체다.
    feedback_sections: Mapped[list[int]] = mapped_column(
        JSON, default=list, server_default="[]"
    )
    auto_gate_one: Mapped[bool] = mapped_column(default=False)
    # 사용자가 형식을 직접 골랐으면 다시 시도할 때도 Router 가 바꾸지 않는다.
    format_selected: Mapped[bool] = mapped_column(default=False)
    retry_count: Mapped[int] = mapped_column(default=0)
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    stage_durations: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)

    article: Mapped[Article] = relationship(back_populates="pipeline_runs")
    validations: Mapped[list[Validation]] = relationship(
        back_populates="pipeline_run",
        cascade="all, delete-orphan",
    )
