from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.base import BaseRepository
from app.models.pipeline_event import PipelineEventRecord


class PipelineEventRepository(BaseRepository[PipelineEventRecord]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, PipelineEventRecord)

    async def find_after(self, run_id: int, event_id: int) -> Sequence[PipelineEventRecord]:
        stmt = (
            select(PipelineEventRecord)
            .where(PipelineEventRecord.run_id == run_id, PipelineEventRecord.id > event_id)
            .order_by(PipelineEventRecord.id)
        )
        return (await self._session.execute(stmt)).scalars().all()

    async def last_id(self, run_id: int) -> int:
        stmt = select(func.max(PipelineEventRecord.id)).where(
            PipelineEventRecord.run_id == run_id
        )
        return (await self._session.execute(stmt)).scalar_one_or_none() or 0
