"""실행 요청을 받아 할 수 있는지 확인하고 DB 에 적는다. 실제로 돌리는 것은 RunManager 다."""

from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.pipeline_event_repo import PipelineEventRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.db.repositories.validation_repo import ValidationRepository
from app.exceptions import (
    ArticleNotFoundError,
    ConflictError,
    InvalidInputError,
    InvalidStateError,
    NotFoundError,
)
from app.formats.registry import DEFAULT_FORMAT
from app.models.article import Article, ArticleLength
from app.models.pipeline_event import PipelineEventRecord
from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus, RunKind
from app.models.validation import Validation
from app.pipeline.plan import first_stage, stage_after
from app.schemas.common import Page
from app.schemas.pipeline import PipelineRunListItem, PipelineRunQuery, PipelineRunResponse
from app.schemas.validation import ValidationReport
from app.utils.file_manager import CONTENT_FILE, CRITIQUE_FILE, FileManager
from app.utils.markdown import split_sections
from app.utils.text import fingerprint

ALREADY_RUNNING = "이미 만들고 있는 글입니다"
# 검수에서 수정을 요청하면 돌아가는 자리
REVISED_AT = {
    PipelineStage.GATE_ONE: PipelineStage.OUTLINER,
    PipelineStage.GATE_TWO: PipelineStage.VALIDATOR,
}
RESUMABLE = (PipelineStatus.FAILED, PipelineStatus.INTERRUPTED, PipelineStatus.CANCELLED)


class PipelineService:
    def __init__(self, session: AsyncSession, file_manager: FileManager) -> None:
        self._session = session
        self._fm = file_manager
        self._articles = ArticleRepository(session)
        self._runs = PipelineRepository(session)
        self._events = PipelineEventRepository(session)
        self._validations = ValidationRepository(session)

    async def start(
        self,
        article_id: int,
        *,
        auto_gate_one: bool = False,
        format_id: str | None = None,
        length: ArticleLength | None = None,
    ) -> PipelineRun:
        """처음부터 새로 쓴다."""
        article = await self._article(article_id)
        # 검수 뒤에 이어 갈 때와 다시 시도할 때도 같은 조건으로 써야 하므로 글에 남긴다.
        format_selected = format_id is not None or article.format_id != DEFAULT_FORMAT
        article.format_id = format_id or article.format_id
        article.length = length or article.length
        run = await self._add(
            PipelineRun(
                article_id=article_id,
                auto_gate_one=auto_gate_one,
                format_selected=format_selected,
                current_stage=first_stage(RunKind.ARTICLE),
            )
        )
        # 넣은 뒤에 확인한다. 먼저 확인하면 그 사이 검수에 도착한 실행을 놓쳐 같은 글이 두 번 돈다.
        if await self._runs.is_waiting(article_id):
            await self._session.rollback()
            raise ConflictError("검수를 기다리는 글입니다. 검수를 마치거나 취소한 뒤 시작해 주세요")
        await self._session.commit()
        return run

    async def approve(self, run_id: int) -> PipelineRun:
        """검수를 통과시키고 다음 스테이지부터 이어 간다."""
        run = await self._waiting_run(run_id)
        # 앞 검수에서 적은 요청은 이미 반영했다. 다음 스테이지가 또 반영하지 않게 비운다.
        return await self._continue(
            run, stage_after(run.current_stage), feedback="", feedback_sections=[]
        )

    async def revise(
        self, run_id: int, feedback: str, sections: Sequence[int] = ()
    ) -> PipelineRun:
        """수정 요청을 반영하고 같은 검수를 다시 기다린다.

        아웃라인 검수에서는 아웃라인을 다시 짜고, 최종 검수에서는 고른 섹션을 고쳐 쓴다.
        """
        run = await self._waiting_run(run_id)
        if run.current_stage == PipelineStage.GATE_TWO:
            await self._check_sections(run.article_id, sections)
        return await self._continue(
            run,
            REVISED_AT[run.current_stage],
            feedback=feedback,
            feedback_sections=sorted(set(sections)),
        )

    async def resume(self, run_id: int) -> PipelineRun:
        """실패했거나 멈춘 실행을 멈춘 스테이지부터 이어 간다."""
        run = await self._run(run_id)
        if run.status not in RESUMABLE:
            raise ConflictError("실패했거나 멈춘 실행만 이어서 할 수 있습니다")
        latest = await self._runs.find_latest(run.article_id, run.kind)
        if latest and latest.id != run.id:
            raise ConflictError("더 최근에 실행한 기록이 있습니다. 가장 최근 것을 이어 가 주세요")
        return await self._continue(run, run.current_stage, retry_count=run.retry_count + 1)

    async def validate_only(self, article_id: int) -> PipelineRun:
        await self._article(article_id)
        run = await self._add(
            PipelineRun(
                article_id=article_id,
                kind=RunKind.VALIDATION,
                current_stage=first_stage(RunKind.VALIDATION),
            )
        )
        await self._session.commit()
        return run

    async def check_cancellable(self, run_id: int) -> None:
        run = await self._run(run_id)
        if run.status in (PipelineStatus.COMPLETED, *RESUMABLE):
            raise InvalidStateError("이미 끝났거나 멈춘 실행입니다")

    async def check_waiting(self, run_id: int) -> None:
        await self._waiting_run(run_id)

    async def get_run(self, run_id: int) -> PipelineRun:
        return await self._run(run_id)

    async def get_open_runs(self) -> Sequence[PipelineRun]:
        return await self._runs.find_open()

    async def search_runs(self, query: PipelineRunQuery) -> Page[PipelineRunListItem]:
        rows, total = await self._runs.search(query)
        items = [
            PipelineRunListItem(
                **PipelineRunResponse.model_validate(run).model_dump(),
                article_title=title,
                resumable=latest and run.kind is RunKind.ARTICLE and run.status in RESUMABLE,
            )
            for run, title, latest in rows
        ]
        return Page(items=items, total=total, page=query.page, limit=query.limit)

    async def get_events(self, run_id: int) -> Sequence[PipelineEventRecord]:
        await self._run(run_id)
        return await self._events.find_after(run_id, 0)

    async def get_article_report(self, article_id: int) -> ValidationReport | None:
        """가장 최근 검증 결과. 검증한 적이 없으면 None."""
        article = await self._article(article_id)
        rows = await self._validations.find_latest_for_article(article_id)
        if not rows:
            return None
        critique = self._fm.read_json(article.slug, CRITIQUE_FILE) or {}
        checked = critique.get("content_hash")
        content = self._fm.read_text(article.slug, CONTENT_FILE) or ""
        return ValidationReport.from_rows(
            rows,
            rewrite=critique.get("rewrite"),
            revision=critique.get("revision"),
            outdated=checked is not None and checked != fingerprint(content),
        )

    async def get_validations(self, run_id: int) -> Sequence[Validation]:
        await self._run(run_id)
        return await self._validations.find_by_pipeline_run(run_id)

    async def _article(self, article_id: int) -> Article:
        article = await self._articles.find_by_id(article_id)
        if article is None:
            raise ArticleNotFoundError
        return article

    async def _run(self, run_id: int) -> PipelineRun:
        run = await self._runs.find_by_id(run_id)
        if run is None:
            raise NotFoundError("실행 기록을 찾을 수 없습니다")
        return run

    async def _waiting_run(self, run_id: int) -> PipelineRun:
        run = await self._run(run_id)
        if run.status != PipelineStatus.PAUSED:
            raise ConflictError("검수를 기다리는 실행이 아닙니다. 이미 처리했을 수 있습니다")
        return run

    async def _check_sections(self, article_id: int, sections: Sequence[int]) -> None:
        article = await self._article(article_id)
        count = len(split_sections(self._fm.read_text(article.slug, CONTENT_FILE) or ""))
        if missing := [number for number in sections if number > count]:
            raise InvalidInputError(
                f"섹션 {', '.join(map(str, missing))}이 없습니다. 이 글의 섹션은 {count}개입니다"
            )

    async def _add(self, run: PipelineRun) -> PipelineRun:
        """실행을 넣는다. 이때부터 저장할 때까지 다른 쓰기는 기다린다."""
        try:
            return await self._runs.create(run)
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(ALREADY_RUNNING) from None

    async def _continue(
        self, run: PipelineRun, stage: PipelineStage, **values: object
    ) -> PipelineRun:
        try:
            moved = await self._runs.transition(
                run.id,
                allowed=(run.status,),
                to=PipelineStatus.PENDING,
                current_stage=stage,
                **values,
            )
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(ALREADY_RUNNING) from None
        if not moved:
            raise ConflictError("이미 처리 중인 요청입니다")
        await self._session.commit()
        await self._session.refresh(run)
        return run
