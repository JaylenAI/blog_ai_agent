from datetime import datetime

from pydantic import BaseModel, Field

from app.models.article import ArticleLength
from app.models.pipeline_run import PipelineStage, PipelineStatus, RunKind
from app.schemas.article import FormatId


class PipelineRunResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    article_id: int
    kind: RunKind
    current_stage: PipelineStage
    status: PipelineStatus
    started_at: datetime | None
    completed_at: datetime | None
    error_message: str
    retry_count: int = 0
    duration_seconds: float | None = None
    stage_durations: dict = {}


class PipelineEventResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    event_type: str
    stage: str
    message: str
    data: dict
    created_at: datetime


class PipelineRunLog(BaseModel):
    run: PipelineRunResponse
    events: list[PipelineEventResponse]


class PipelineStartRequest(BaseModel):
    article_id: int
    auto_gate_one: bool = False
    format_id: FormatId | None = None
    length: ArticleLength | None = None


class ReviseRequest(BaseModel):
    feedback: str = Field(min_length=1, max_length=4000)


class ValidateOnlyRequest(BaseModel):
    article_id: int
