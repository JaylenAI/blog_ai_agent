import enum

from sqlalchemy import JSON, Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

NAME_MAX_LENGTH = 100


class WebhookEvent(enum.StrEnum):
    PIPELINE_COMPLETE = "pipeline_complete"
    GATE_PENDING = "gate_pending"
    PIPELINE_ERROR = "pipeline_error"


class Webhook(TimestampMixin, Base):
    __tablename__ = "webhooks"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(NAME_MAX_LENGTH), default="")
    url: Mapped[str] = mapped_column(Text)
    events: Mapped[list[str]] = mapped_column(JSON, default=list)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
