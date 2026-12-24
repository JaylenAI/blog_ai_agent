"""서버가 켜질 때 검색 색인을 뒤에서 맞춘다. 글이 많아도 서버가 바로 뜬다."""

import asyncio
from contextlib import suppress

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db.session import async_session_factory
from app.services.article_index import ArticleIndex
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)


class SearchIndexer:
    def __init__(self, sessions: async_sessionmaker[AsyncSession] = async_session_factory) -> None:
        self._sessions = sessions
        self._task: asyncio.Task[None] | None = None

    @property
    def busy(self) -> bool:
        return self._task is not None and not self._task.done()

    def start(self) -> None:
        self._task = asyncio.create_task(self._sync())

    async def stop(self) -> None:
        if self._task is None:
            return
        self._task.cancel()
        with suppress(asyncio.CancelledError):
            await self._task

    async def _sync(self) -> None:
        try:
            async with self._sessions() as session:
                changed = await ArticleIndex(session, FileManager()).sync()
        except Exception:
            logger.exception("검색 색인을 맞추지 못했습니다. 서버를 다시 켜면 이어서 합니다")
            return
        if changed:
            logger.info("검색 색인: 글 %d편을 맞췄습니다", changed)
