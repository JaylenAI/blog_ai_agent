from datetime import datetime

from pydantic import BaseModel

from app.models.article import ArticleLength
from app.models.pipeline_run import PipelineStage, PipelineStatus


class PipelineRunResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    article_id: int
    current_stage: PipelineStage
    status: PipelineStatus
    started_at: datetime | None
    completed_at: datetime | None
    error_message: str
    retry_count: int = 0
    duration_seconds: float | None = None
    stage_durations: dict = {}


class PipelineStartRequest(BaseModel):
    article_id: int
    auto_gate_one: bool = False
    format_id: str | None = None
    length: ArticleLength | None = None
