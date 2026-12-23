from app.db.repositories.article_repo import ArticleRepository
from app.models.article import Article
from app.services.publish_service import CONTENT_FILE, PublishService
from app.utils.file_manager import FileManager
from app.utils.text import count_characters


class ContentService:
    """본문을 바꾸는 길은 여기 하나다. 이전 판 보관, 글자 수, 내보낸 HTML 이 함께 움직인다."""

    def __init__(
        self, repo: ArticleRepository, file_manager: FileManager, publish: PublishService
    ) -> None:
        self._repo = repo
        self._fm = file_manager
        self._publish = publish

    async def save(self, article: Article, content: str) -> int:
        self._fm.backup_content(article.slug)
        self._fm.write_text(article.slug, CONTENT_FILE, content)
        return await self._settle(article, content)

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
        return article.word_count
