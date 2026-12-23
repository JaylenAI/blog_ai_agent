from collections.abc import Sequence

from app.db.repositories.article_repo import ArticleRepository
from app.models.article import Article, ArticleStatus
from app.schemas.article import ArticleCreate, ArticleUpdate
from app.schemas.settings import BatchUpdateRequest
from app.utils.file_manager import FileManager
from app.utils.slug import generate_slug


class ArticleService:
    def __init__(self, repo: ArticleRepository, file_manager: FileManager | None = None) -> None:
        self._repo = repo
        self._fm = file_manager

    async def create(self, data: ArticleCreate) -> Article:
        slug = generate_slug(data.topic)

        existing = await self._repo.find_by_slug(slug)
        if existing:
            count = await self._repo.count()
            slug = f"{slug}-{count + 1}"

        article = Article(
            slug=slug,
            title=data.title or data.topic,
            topic=data.topic,
            category=data.category,
            format_id=data.format_id,
            status=ArticleStatus.DRAFT,
            content_path=f".sisyphus/{slug}",
        )
        return await self._repo.create(article)

    async def get_by_id(self, article_id: int) -> Article | None:
        return await self._repo.find_by_id(article_id)

    async def get_by_slug(self, slug: str) -> Article | None:
        return await self._repo.find_by_slug(slug)

    async def list_all(
        self, *, offset: int = 0, limit: int = 50
    ) -> tuple[Sequence[Article], int]:
        articles = await self._repo.find_all(offset=offset, limit=limit)
        total = await self._repo.count()
        return articles, total

    async def update(
        self, article_id: int, data: ArticleUpdate
    ) -> Article | None:
        article = await self._repo.find_by_id(article_id)
        if not article:
            return None

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(article, field, value)

        return await self._repo.update(article)

    async def batch_update(self, data: BatchUpdateRequest) -> tuple[int, list[int]]:
        """고친 글 수와 찾지 못한 글 id. 태그는 발행 키트가 읽는 meta.json 에도 적는다."""
        changes = ArticleUpdate(
            **data.model_dump(include={"category", "status", "tags"}, exclude_none=True)
        )
        updated = 0
        not_found: list[int] = []
        for article_id in dict.fromkeys(data.article_ids):
            article = await self.update(article_id, changes)
            if article is None:
                not_found.append(article_id)
                continue
            if data.tags is not None:
                self._write_tags(article.slug, data.tags)
            updated += 1
        return updated, not_found

    def _write_tags(self, slug: str, tags: list[str]) -> None:
        if not self._fm:
            return
        meta = self._fm.read_json(slug, "meta.json")
        if isinstance(meta, dict):
            self._fm.write_json(slug, "meta.json", {**meta, "seo_keywords": tags})

    async def delete(self, article_id: int) -> bool:
        article = await self._repo.find_by_id(article_id)
        if not article:
            return False
        if self._fm:
            self._fm.delete_article_dir(article.slug)
        await self._repo.delete(article)
        return True
