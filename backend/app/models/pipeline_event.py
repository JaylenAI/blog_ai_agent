from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UtcDateTime


class PipelineEventRecord(Base):
    """실행이 남긴 이벤트. id 가 순번이라 화면은 마지막으로 받은 것 다음부터 이어 받는다."""

    __tablename__ = "pipeline_events"
    __table_args__ = (
        Index("ix_pipeline_events_run_id_id", "run_id", "id"),
        # 글을 지운 뒤에도 순번을 다시 쓰지 않는다.
        {"sqlite_autoincrement": True},
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("pipeline_runs.id", ondelete="CASCADE"))
    event_type: Mapped[str] = mapped_column(String(40))
    stage: Mapped[str] = mapped_column(String(40), default="")
    message: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, server_default=func.now())
