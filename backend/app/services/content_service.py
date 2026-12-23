from typing import NamedTuple

from app.db.repositories.article_repo import ArticleRepository
from app.models.article import Article
from app.services.article_index import ArticleIndex
from app.services.publish_service import PublishService
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.text import count_characters, fingerprint


class SavedContent(NamedTuple):
    word_count: int
    revision: str
    """저장한 본문의 지문. 이어서 저장할 때 다시 보낸다."""


class ContentService:
    """본문을 바꾸는 길은 여기 하나다. 이전 판, 글자 수, 내보낸 HTML, 검색 색인이 함께 움직인다."""

    def __init__(
        self,
        repo: ArticleRepository,
        file_manager: FileManager,
        publish: PublishService,
        index: ArticleIndex,
    ) -> None:
        self._repo = repo
        self._fm = file_manager
        self._publish = publish
        self._index = index

    async def save(self, article: Article, content: str, continues: str = "") -> SavedContent:
        """continues 가 지금 본문의 지문이면 같은 편집을 이어 저장하는 것이다."""
        self._fm.replace_content(article.slug, content, continues)
        return SavedContent(await self._settle(article, content), fingerprint(content))

    async def restore(self, article: Article, version_id: str) -> int | None:
        """되돌린 본문의 글자 수. 그런 판이 없으면 None."""
        if not self._fm.restore_version(article.slug, version_id):
            return None
        content = self._fm.read_text(article.slug, CONTENT_FILE) or ""
        return await self._settle(article, content)

    async def _settle(self, article: Article, content: str) -> int:
        self._publish.refresh_export(article.slug)
        article.word_count = count_characters(content)
        await self._repo.update(article)
        await self._index.refresh(article)
        return article.word_count
