from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.base import BaseRepository
from app.models.article import Article, ArticleStatus
from app.models.pipeline_run import BUSY_STATUSES, PipelineRun


class ArticleRepository(BaseRepository[Article]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Article)

    async def find_by_slug(self, slug: str) -> Article | None:
        stmt = select(Article).where(Article.slug == slug)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def is_running(self, article_id: int) -> bool:
        stmt = select(PipelineRun.id).where(
            PipelineRun.article_id == article_id, PipelineRun.status.in_(BUSY_STATUSES)
        )
        return (await self._session.scalar(stmt)) is not None

    async def slugs_starting_with(self, prefix: str) -> set[str]:
        stmt = select(Article.slug).where(Article.slug.startswith(prefix, autoescape=True))
        return set(await self._session.scalars(stmt))

    async def find_by_status(
        self, status: ArticleStatus
    ) -> list[Article]:
        stmt = (
            select(Article)
            .where(Article.status == status)
            .order_by(Article.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
