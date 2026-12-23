from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field

from app.models.article import ArticleLength
from app.models.pipeline_run import PipelineStage, PipelineStatus, RunKind
from app.models.validation import ValidationCategory
from app.schemas.article import FormatId
from app.schemas.common import PageQuery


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
    # 단계마다 실제로 일한 시간(초)
    stage_durations: dict[str, float] = {}


class PipelineRunQuery(PageQuery):
    """실행 기록을 거르는 조건. 비운 조건은 가리지 않는다."""

    article_id: int | None = None
    kind: RunKind | None = None
    status: list[PipelineStatus] = []


class PipelineRunListItem(PipelineRunResponse):
    article_title: str
    # 멈춘 단계부터 이어 갈 수 있는지. 같은 글을 더 최근에 돌렸으면 이어 가지 못한다.
    resumable: bool


class PipelineEventResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    event_type: str
    stage: str
    message: str
    data: dict[str, Any]
    created_at: datetime


class PipelineRunResult(BaseModel):
    """스트림 없이 부른 실행이 멈추거나 끝날 때까지 남긴 이벤트."""

    events: list[PipelineEventResponse]
    run_id: int


class CancelledRun(BaseModel):
    status: Literal[PipelineStatus.CANCELLED] = PipelineStatus.CANCELLED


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
    # 최종 검수에서 고칠 섹션의 번호(1부터). 비우면 글 전체에서 고친다.
    sections: list[Annotated[int, Field(ge=1)]] = []


class ValidateOnlyRequest(BaseModel):
    article_id: int


class ResearchSourceInfo(BaseModel):
    model_config = {"from_attributes": True}

    id: str
    label: str
    description: str


class CheckItem(BaseModel):
    category: ValidationCategory
    item: str
    # 규칙으로 재는지, 모델에게 묻는지
    by: Literal["rule", "model"]


class PublishCheckItem(BaseModel):
    """발행하기 전에 사람이 직접 확인하는 것."""

    model_config = {"from_attributes": True}

    id: str
    label: str
    hint: str


class PipelineGuide(BaseModel):
    """글이 어떤 자료와 기준으로 만들어지는지."""

    sources: list[ResearchSourceInfo]
    min_references: int
    checks: list[CheckItem]
    publish_checklist: list[PublishCheckItem]
