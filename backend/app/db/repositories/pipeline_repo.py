from collections.abc import Iterable, Sequence
from typing import Any, cast

from sqlalchemy import CursorResult, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.base import BaseRepository
from app.models.pipeline_run import (
    BUSY_STATUSES,
    OPEN_STATUSES,
    PipelineRun,
    PipelineStatus,
    RunKind,
)


class PipelineRepository(BaseRepository[PipelineRun]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, PipelineRun)

    async def find_by_article_id(
        self, article_id: int
    ) -> list[PipelineRun]:
        stmt = (
            select(PipelineRun)
            .where(PipelineRun.article_id == article_id)
            .order_by(PipelineRun.id.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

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
