import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.middleware.error_handler import register_error_handlers
from app.api.middleware.rate_limiter import RateLimiterMiddleware
from app.api.middleware.request_logger import RequestLoggerMiddleware
from app.api.router import api_router
from app.config import settings
from app.db.migrate import upgrade_database
from app.db.session import async_session_factory
from app.exceptions import DomainError
from app.formats import get_format_registry
from app.services.legacy_files import adopt_legacy_settings, adopt_legacy_webhooks
from app.services.user_settings import UserSettings
from app.services.webhook_delivery import finish_sending
from app.utils.logger import get_logger, set_log_level, setup_logging
from app.version import VERSION

logger = get_logger(__name__)

_shutdown_event = asyncio.Event()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    setup_logging(settings.log_level)
    adopt_legacy_settings()
    _apply_saved_log_level()
    await upgrade_database()
    async with async_session_factory() as session:
        await adopt_legacy_webhooks(session)
    registry = get_format_registry()
    logger.info(
        "Blog AI Agent 시작 (port=%d, formats=%d)",
        settings.backend_port,
        len(registry.format_ids),
    )
    yield
    logger.info("Blog AI Agent 종료 시작 — 실행 중인 파이프라인 일시정지")
    await _pause_running_pipelines()
    await finish_sending()
    _shutdown_event.set()
    logger.info("Blog AI Agent 종료 완료")


def _apply_saved_log_level() -> None:
    """설정 파일이 깨져 있어도 서버는 떠야 한다. 이유는 화면의 설정 창이 알려 준다."""
    try:
        set_log_level(UserSettings().general.log_level)
    except DomainError as e:
        logger.error("%s", e)


async def _pause_running_pipelines() -> None:
    from app.db.repositories.pipeline_repo import PipelineRepository
    from app.models.pipeline_run import PipelineStatus

    async with async_session_factory() as session:
        repo = PipelineRepository(session)
        running = await repo.find_running()
        for run in running:
            run.status = PipelineStatus.PAUSED
            logger.info("파이프라인 run_id=%d PAUSED로 전환", run.id)
        await session.commit()


def create_app() -> FastAPI:
    app = FastAPI(
        title="Blog AI Agent",
        description="AI 기반 블로그 자동화 플랫폼",
        version=VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(RateLimiterMiddleware, limit=60, window=60)
    app.add_middleware(RequestLoggerMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            f"http://localhost:{settings.frontend_port}",
            f"http://127.0.0.1:{settings.frontend_port}",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_error_handlers(app)
    app.include_router(api_router, prefix="/api")

    return app


app = create_app()
