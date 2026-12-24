from collections.abc import Iterable, Sequence
from typing import Any, cast

from sqlalchemy import ColumnElement, CursorResult, exists, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.db.repositories.base import BaseRepository
from app.models.article import Article
from app.models.pipeline_run import (
    BUSY_STATUSES,
    OPEN_STATUSES,
    PipelineRun,
    PipelineStatus,
    RunKind,
)
from app.schemas.pipeline import PipelineRunQuery


class PipelineRepository(BaseRepository[PipelineRun]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, PipelineRun)

    async def search(
        self, query: PipelineRunQuery
    ) -> tuple[Sequence[tuple[PipelineRun, str, bool]], int]:
        """조건에 맞는 한 쪽(실행, 글 제목, 그 글의 마지막 실행인지)과 전체 수. 최근 것부터."""
        conditions: list[ColumnElement[bool]] = []
        if query.article_id is not None:
            conditions.append(PipelineRun.article_id == query.article_id)
        if query.kind is not None:
            conditions.append(PipelineRun.kind == query.kind)
        if query.status:
            conditions.append(PipelineRun.status.in_(query.status))
        count = select(func.count()).select_from(PipelineRun).where(*conditions)
        newer = aliased(PipelineRun)
        superseded = exists().where(
            newer.article_id == PipelineRun.article_id,
            newer.kind == PipelineRun.kind,
            newer.id > PipelineRun.id,
        )
        page = (
            select(PipelineRun, Article.title, ~superseded)
            .join(PipelineRun.article)
            .where(*conditions)
            .order_by(PipelineRun.id.desc())
            .offset(query.offset)
            .limit(query.limit)
        )
        rows = (await self._session.execute(page)).tuples().all()
        return rows, await self._session.scalar(count) or 0

    async def find_latest(self, article_id: int, kind: RunKind) -> PipelineRun | None:
        stmt = (
            select(PipelineRun)
            .where(PipelineRun.article_id == article_id, PipelineRun.kind == kind)
            .order_by(PipelineRun.id.desc())
            .limit(1)
        )
        return (await self._session.execute(stmt)).scalar_one_or_none()

    async def is_waiting(self, article_id: int) -> bool:
        """그 글에 검수를 기다리는 실행이 있는지."""
        stmt = select(PipelineRun.id).where(
            PipelineRun.article_id == article_id, PipelineRun.status == PipelineStatus.PAUSED
        )
        return (await self._session.execute(stmt.limit(1))).first() is not None

    async def find_open(self) -> Sequence[PipelineRun]:
        """끝나지 않은 실행을 모두 돌려준다. 최근 것부터."""
        stmt = (
            select(PipelineRun)
            .where(PipelineRun.status.in_(OPEN_STATUSES))
            .order_by(PipelineRun.id.desc())
        )
        return (await self._session.execute(stmt)).scalars().all()

    async def find_busy(self) -> Sequence[PipelineRun]:
        stmt = select(PipelineRun).where(PipelineRun.status.in_(BUSY_STATUSES))
        return (await self._session.execute(stmt)).scalars().all()

    async def transition(
        self,
        run_id: int,
        *,
        allowed: Iterable[PipelineStatus],
        to: PipelineStatus,
        **values: object,
    ) -> bool:
        """지금 상태가 allowed 일 때만 바꾼다. 같은 요청이 두 번 와도 하나만 성공한다."""
        stmt = (
            update(PipelineRun)
            .where(PipelineRun.id == run_id, PipelineRun.status.in_(tuple(allowed)))
            .values(status=to, **values)
        )
        result = await self._session.execute(stmt)
        return cast(CursorResult[Any], result).rowcount == 1
