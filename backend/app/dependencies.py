from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.claude.client import ClaudeClient
from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.db.repositories.webhook_repo import WebhookRepository
from app.db.session import async_session_factory
from app.exceptions import ArticleNotFoundError
from app.models.article import Article
from app.services.article_index import ArticleIndex
from app.services.article_service import ArticleService
from app.services.content_service import ContentService
from app.services.health_service import HealthService
from app.services.obsidian_service import ObsidianService
from app.services.pipeline_service import PipelineService
from app.services.publish_service import PublishService
from app.services.run_manager import RunManager
from app.services.start_limiter import StartLimiter
from app.services.user_settings import UserSettings
from app.services.webhook_service import WebhookService
from app.utils.file_manager import FileManager


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# scope="function" 이면 응답을 보내기 전에 저장이 끝난다. 기본값은 응답 뒤에 저장해서,
# 글을 만들자마자 온 다음 요청이 그 글을 찾지 못한다.
DbSession = Annotated[AsyncSession, Depends(get_db, scope="function")]


async def get_article_repo(
    db: DbSession,
) -> ArticleRepository:
    return ArticleRepository(db)


async def get_pipeline_repo(
    db: DbSession,
) -> PipelineRepository:
    return PipelineRepository(db)


def get_webhook_service(db: DbSession) -> WebhookService:
    return WebhookService(WebhookRepository(db))


def get_claude_client() -> ClaudeClient:
    return ClaudeClient()


def get_file_manager() -> FileManager:
    return FileManager()


def get_article_index(
    db: DbSession, fm: FileManager = Depends(get_file_manager)
) -> ArticleIndex:
    return ArticleIndex(db, fm)


async def get_article_service(
    repo: ArticleRepository = Depends(get_article_repo),
    fm: FileManager = Depends(get_file_manager),
    index: ArticleIndex = Depends(get_article_index),
) -> ArticleService:
    return ArticleService(repo, fm, index)


async def get_article_or_404(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
) -> Article:
    article = await service.get_by_id(article_id)
    if not article:
        raise ArticleNotFoundError
    return article


def get_user_settings() -> UserSettings:
    return UserSettings()


def get_health_service(
    db: DbSession, user_settings: UserSettings = Depends(get_user_settings)
) -> HealthService:
    return HealthService(db, user_settings)


def get_publish_service(
    fm: FileManager = Depends(get_file_manager),
    user_settings: UserSettings = Depends(get_user_settings),
) -> PublishService:
    return PublishService(fm, user_settings)


def get_obsidian_service(
    fm: FileManager = Depends(get_file_manager),
    user_settings: UserSettings = Depends(get_user_settings),
) -> ObsidianService:
    return ObsidianService(fm, user_settings.obsidian)


async def get_content_service(
    repo: ArticleRepository = Depends(get_article_repo),
    fm: FileManager = Depends(get_file_manager),
    publish: PublishService = Depends(get_publish_service),
    index: ArticleIndex = Depends(get_article_index),
) -> ContentService:
    return ContentService(repo, fm, publish, index)


async def get_pipeline_service(
    db: DbSession, fm: FileManager = Depends(get_file_manager)
) -> PipelineService:
    return PipelineService(db, fm)


def get_run_manager(request: Request) -> RunManager:
    """서버가 켜질 때 하나만 만든다. 도는 실행의 목록을 요청끼리 나눠 봐야 하기 때문이다."""
    manager: RunManager = request.app.state.runs
    return manager


def get_start_limiter(request: Request) -> StartLimiter:
    """실행을 시작할 수 있을 때만 돌려준다. 글이나 실행의 상태를 바꾸기 전 에 막아야 한다."""
    limiter: StartLimiter = request.app.state.start_limiter
    limiter.check()
    return limiter
