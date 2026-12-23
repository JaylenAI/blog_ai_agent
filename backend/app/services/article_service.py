from collections.abc import Sequence
from datetime import datetime

from sqlalchemy.exc import IntegrityError

from app.db.repositories.article_repo import ArticleRepository
from app.exceptions import ConflictError, InvalidStateError
from app.models.article import Article, ArticleStatus
from app.schemas.article import ArticleCreate, ArticleUpdate
from app.schemas.settings import BatchUpdateRequest
from app.utils.file_manager import FileManager
from app.utils.slug import generate_slug

SLUG_ATTEMPTS = 20
MAX_SAME_TOPIC = 10_000


class ArticleService:
    def __init__(self, repo: ArticleRepository, file_manager: FileManager | None = None) -> None:
        self._repo = repo
        self._fm = file_manager

    async def create(self, data: ArticleCreate) -> Article:
        base = generate_slug(data.topic)
        for _ in range(SLUG_ATTEMPTS):
            slug = await self._free_slug(base)
            try:
                return await self._repo.create(self._new_article(slug, data))
            except IntegrityError:
                # 번호를 고르는 사이에 같은 주제의 다른 요청이 그 번호를 가져갔다.
                await self._repo.rollback()
        raise InvalidStateError("같은 주제로 만드는 요청이 몰렸습니다. 잠시 뒤 다시 시도해 주세요")

    async def _free_slug(self, base: str) -> str:
        taken = await self._repo.slugs_starting_with(base)
        for number in range(1, MAX_SAME_TOPIC + 1):
            slug = base if number == 1 else f"{base}-{number}"
            if slug not in taken and not (self._fm and self._fm.has_article(slug)):
                return slug
        raise InvalidStateError(f"같은 주제의 글이 너무 많습니다 (최대 {MAX_SAME_TOPIC}개)")

    @staticmethod
    def _new_article(slug: str, data: ArticleCreate) -> Article:
        return Article(
            slug=slug,
            title=data.title or data.topic,
            topic=data.topic,
            category=data.category,
            format_id=data.format_id,
            status=ArticleStatus.DRAFT,
            content_path=f".sisyphus/{slug}",
        )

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

    async def schedule(self, article_id: int, at: datetime | None) -> Article | None:
        article = await self._repo.find_by_id(article_id)
        if not article:
            return None
        article.scheduled_at = at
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
        if await self._repo.is_running(article_id):
            raise ConflictError("지금 만들고 있는 글입니다. 먼저 생성을 취소해 주세요")
        await self._repo.delete(article)
        if self._fm:
            self._fm.delete_article_dir(article.slug)
        return True
