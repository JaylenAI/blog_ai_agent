from collections.abc import Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.base import BaseRepository
from app.models.pipeline_run import PipelineRun
from app.models.validation import Validation


class ValidationRepository(BaseRepository[Validation]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Validation)

    async def find_by_pipeline_run(self, run_id: int) -> Sequence[Validation]:
        stmt = (
            select(Validation)
            .where(Validation.pipeline_run_id == run_id)
            .order_by(Validation.id)
        )
        result = await self._session.execute(stmt)
        return result.scalars().all()

    async def find_latest_for_article(self, article_id: int) -> Sequence[Validation]:
        """그 글을 가장 최근에 검증한 실행의 결과. 검증한 적이 없으면 비어 있다."""
        latest_run = (
            select(func.max(Validation.pipeline_run_id))
            .join(PipelineRun, PipelineRun.id == Validation.pipeline_run_id)
            .where(PipelineRun.article_id == article_id)
            .scalar_subquery()
        )
        stmt = (
            select(Validation)
            .where(Validation.pipeline_run_id == latest_run)
            .order_by(Validation.id)
        )
        result = await self._session.execute(stmt)
        return result.scalars().all()

    async def replace_for_run(self, run_id: int, rows: Sequence[Validation]) -> None:
        await self._session.execute(
            delete(Validation).where(Validation.pipeline_run_id == run_id)
        )
        self._session.add_all(rows)
        await self._session.flush()
