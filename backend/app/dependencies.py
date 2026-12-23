from collections.abc import AsyncGenerator

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.claude.client import ClaudeClient
from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.db.session import async_session_factory
from app.models.article import Article
from app.services.article_service import ArticleService
from app.services.content_service import ContentService
from app.services.pipeline_service import PipelineService
from app.services.publish_service import PublishService
from app.services.user_settings import UserSettings
from app.utils.file_manager import FileManager


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def get_article_repo(
    db: AsyncSession = Depends(get_db),
) -> ArticleRepository:
    return ArticleRepository(db)


async def get_pipeline_repo(
    db: AsyncSession = Depends(get_db),
) -> PipelineRepository:
    return PipelineRepository(db)


def get_claude_client() -> ClaudeClient:
    return ClaudeClient()


def get_file_manager() -> FileManager:
    return FileManager()


async def get_article_service(
    repo: ArticleRepository = Depends(get_article_repo),
    fm: FileManager = Depends(get_file_manager),
) -> ArticleService:
    return ArticleService(repo, fm)


async def get_article_or_404(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
) -> Article:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return article


def get_user_settings() -> UserSettings:
    return UserSettings()


def get_publish_service(
    fm: FileManager = Depends(get_file_manager),
    user_settings: UserSettings = Depends(get_user_settings),
) -> PublishService:
    return PublishService(fm, user_settings)


async def get_content_service(
    repo: ArticleRepository = Depends(get_article_repo),
    fm: FileManager = Depends(get_file_manager),
    publish: PublishService = Depends(get_publish_service),
) -> ContentService:
    return ContentService(repo, fm, publish)


async def get_pipeline_service(
    db: AsyncSession = Depends(get_db),
    claude: ClaudeClient = Depends(get_claude_client),
    fm: FileManager = Depends(get_file_manager),
) -> PipelineService:
    return PipelineService(db, claude, fm)


def create_pipeline_service(session: AsyncSession) -> PipelineService:
    return PipelineService(session, ClaudeClient(), FileManager())
