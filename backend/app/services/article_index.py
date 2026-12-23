"""글이 바뀔 때마다 검색 색인을 맞추고, 서버가 켜질 때 색인과 본문 숫자 가운데 옛것을 고친다."""

import asyncio
import hashlib
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.article_search_repo import ArticleSearchRepository, IndexEntry
from app.models.article import Article
from app.services.article_metadata import body_counts
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.logger import get_logger
from app.utils.search_text import to_index_text

logger = get_logger(__name__)

# 색인하는 방법이나 본문을 세는 방법을 바꾸면 올린다. 서버가 켜질 때 모든 글을 다시 읽는다.
INDEX_VERSION = 3
# 한 번에 저장하는 글 수. 그동안 다른 저장이 기다리므로 작게 잡는다.
BATCH = 50


class ArticleIndex:
    def __init__(self, session: AsyncSession, file_manager: FileManager) -> None:
        self._session = session
        self._fm = file_manager
        self._search = ArticleSearchRepository(session)
        self._articles = ArticleRepository(session)

    async def refresh(self, article: Article) -> None:
        """제목 · 태그 · 본문이 색인과 다르면 다시 넣는다."""
        if await self._search.signature_of(article.id) != self._signature(article):
            entry, _ = await asyncio.to_thread(self._read, article)
            await self._search.put([entry])

    async def remove(self, article_id: int) -> None:
        await self._search.remove([article_id])

    async def sync(self) -> int:
        """색인에 없거나 달라진 글을 모두 다시 넣고, 지워진 글은 뺀다. 고친 수를 돌려준다."""
        articles = await self._articles.find_for_index()
        known = await self._search.signatures()
        gone = known.keys() - {article.id for article in articles}
        stale = await asyncio.to_thread(
            lambda: [a for a in articles if known.get(a.id) != self._signature(a)]
        )
        # 하나씩 바꾸면 지운 표시가 쌓여 느려진다. 대부분 달라졌으면 비우고 새로 만든다.
        if len(stale) * 2 > len(articles):
            await self._search.clear()
            stale = list(articles)
        elif gone:
            await self._search.remove(gone)
        await self._session.commit()
        for start in range(0, len(stale), BATCH):
            await self._sync_batch([article.id for article in stale[start : start + BATCH]])
        return len(gone) + len(stale)

    async def _sync_batch(self, article_ids: Sequence[int]) -> None:
        # 먼저 지워 쓰기 차례를 잡은 뒤에 글과 파일을 읽는다. 그 사이 사람이 고친 제목이나
        # 본문을 옛 내용으로 덮지 않고, 지운 글을 되살리지도 않는다.
        await self._search.remove(article_ids)
        articles = await self._articles.find_for_index(article_ids)
        found = await asyncio.to_thread(lambda: [self._read(a) for a in articles])
        await self._search.put([entry for entry, _ in found])
        for entry, counts in found:
            if counts:
                await self._articles.correct_counts(entry.article_id, counts)
        await self._session.commit()

    def _read(self, article: Article) -> tuple[IndexEntry, dict[str, int]]:
        """색인할 내용과 본문의 숫자. 아직 본문이 없으면 숫자도 없다."""
        signature = self._signature(article)
        body = self._fm.read_text(article.slug, CONTENT_FILE) or ""
        entry = IndexEntry(
            article_id=article.id,
            words=to_index_text(f"{_heading_text(article)}\n{body}"),
            signature=signature,
        )
        return entry, body_counts(article.slug, body, self._fm) if body else {}

    def _signature(self, article: Article) -> str:
        heading = hashlib.sha1(_heading_text(article).encode(), usedforsecurity=False).hexdigest()
        return f"{INDEX_VERSION}:{heading}:{self._fm.stamp(article.slug, CONTENT_FILE)}"


def _heading_text(article: Article) -> str:
    return "\n".join([article.title, article.topic, article.category, *(article.tags or [])])
