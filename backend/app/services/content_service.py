from app.db.repositories.article_repo import ArticleRepository
from app.models.article import Article
from app.schemas.article import SavedContent
from app.services.article_index import ArticleIndex
from app.services.article_metadata import count_body
from app.services.publish_service import PublishService
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.text import fingerprint


class ContentService:
    """본문을 바꾸는 길은 여기 하나다. 이전 판, 글자와 그림 수, 내보낸 HTML, 검색 색인이 함께 움직인다."""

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
        word_count = await self._settle(article, content)
        return SavedContent(word_count=word_count, revision=fingerprint(content))

    async def restore(self, article: Article, version_id: str) -> int | None:
        """되돌린 본문의 글자 수. 그런 판이 없으면 None."""
        if not self._fm.restore_version(article.slug, version_id):
            return None
        content = self._fm.read_text(article.slug, CONTENT_FILE) or ""
        return await self._settle(article, content)

    async def _settle(self, article: Article, content: str) -> int:
        self._publish.refresh_export(article.slug)
        count_body(article, content, self._fm)
        await self._repo.update(article)
        await self._index.refresh(article)
        return article.word_count
