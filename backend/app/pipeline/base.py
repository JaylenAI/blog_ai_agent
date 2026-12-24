from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.models.article import ArticleLength


@dataclass
class StageInput:
    article_id: int
    slug: str
    topic: str
    title: str = ""
    format_id: str = "concept"
    # 사용자가 형식을 직접 골랐으면 Router 가 바꾸지 않는다.
    format_selected: bool = False
    length: str = ArticleLength.STANDARD
    # 검수에서 돌려보내며 적은 수정 요청
    feedback: str = ""
    # 그 요청이 가리키는 섹션의 번호(1부터). 비어 있으면 글 전체다.
    feedback_sections: list[int] = field(default_factory=list)
    # 진행 소식 없이 이 시간(초)이 지나면 스테이지가 중단된다.
    time_limit: float | None = None
    data: dict[str, Any] = field(default_factory=dict)


@dataclass
class StageOutput:
    stage_name: str
    success: bool
    data: dict[str, Any] = field(default_factory=dict)
    error: str = ""


@dataclass
class PipelineEvent:
    event_type: str
    stage: str
    message: str
    data: dict[str, Any] = field(default_factory=dict)


ProgressCallback = Callable[[PipelineEvent], None]


class Stage(ABC):
    @property
    @abstractmethod
    def name(self) -> str: ...

    @abstractmethod
    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput: ...
