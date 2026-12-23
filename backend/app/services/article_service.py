import asyncio
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy.exc import IntegrityError

from app.db.repositories.article_repo import ArticleRepository
from app.exceptions import ConflictError, InvalidStateError
from app.models.article import Article, ArticleStatus
from app.schemas.article import (
    ArticleCreate,
    ArticleListItem,
    ArticleListResponse,
    ArticleQuery,
    ArticleStats,
    ArticleStatsQuery,
    ArticleUpdate,
)
from app.schemas.settings import BatchUpdateRequest, BatchUpdateResult
from app.services.article_index import ArticleIndex
from app.services.article_status import clear_publication, record_publication, set_by_hand
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.search_text import excerpt, missing_words
from app.utils.slug import generate_slug

SLUG_ATTEMPTS = 20
MAX_SAME_TOPIC = 10_000
# 고친 값을 meta.json 의 어느 칸에 적는지. 다음 생성 · 썸네일 · Obsidian 노트가 그 파일을 읽는다.
META_FIELDS = {"title": "title", "category": "category", "tags": "seo_keywords"}
BEING_WRITTEN = "만들고 있거나 검수를 기다리는 글입니다. 끝난 뒤에 바꿔 주세요"


class ArticleService:
    def __init__(
        self, repo: ArticleRepository, file_manager: FileManager, index: ArticleIndex
    ) -> None:
        self._repo = repo
        self._fm = file_manager
        self._index = index

    async def create(self, data: ArticleCreate) -> Article:
        base = generate_slug(data.topic)
        for _ in range(SLUG_ATTEMPTS):
            slug = await self._free_slug(base)
            try:
                article = await self._repo.create(self._new_article(slug, data))
            except IntegrityError:
                # 번호를 고르는 사이에 같은 주제의 다른 요청이 그 번호를 가져갔다.
                await self._repo.rollback()
                continue
            await self._index.refresh(article)
            return article
        raise InvalidStateError("같은 주제로 만드는 요청이 몰렸습니다. 잠시 뒤 다시 시도해 주세요")

    async def _free_slug(self, base: str) -> str:
        taken = await self._repo.slugs_starting_with(base)
        for number in range(1, MAX_SAME_TOPIC + 1):
            slug = base if number == 1 else f"{base}-{number}"
            if slug not in taken and not self._fm.has_article(slug):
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

    async def search(self, query: ArticleQuery) -> ArticleListResponse:
        articles, total = await self._repo.search(query)
        items = [ArticleListItem.model_validate(article) for article in articles]
        if query.q.strip():
            await asyncio.to_thread(self._add_excerpts, items, query.q)
        return ArticleListResponse(items=items, total=total, page=query.page, limit=query.limit)

    def _add_excerpts(self, items: list[ArticleListItem], query: str) -> None:
        for item in items:
            # 제목만 보고는 왜 찾혔는지 알 수 없을 때만 찾은 자리를 보여 준다.
            if words := missing_words(item.title, query):
                body = self._fm.read_text(item.slug, CONTENT_FILE) or ""
                tags = " ".join(f"#{tag}" for tag in item.tags)
                places = (excerpt(text, words) for text in (body, item.topic, tags, item.category))
                item.excerpt = next(filter(None, places), None)

    async def update(self, article: Article, data: ArticleUpdate) -> Article:
        """보낸 칸만 고친다. 값이 없는(null) 칸은 보내지 않은 것으로 본다."""
        changes = data.model_dump(exclude_none=True)
        if status := changes.pop("status", None):
            await self._ensure_settled(article)
            set_by_hand(article, status)
        for field, value in changes.items():
            setattr(article, field, value)

        await self._repo.update(article)
        await self._index.refresh(article)
        self._write_meta(article.slug, changes)
        return article

    async def record_publication(self, article: Article, url: str) -> Article:
        await self._ensure_settled(article)
        record_publication(article, url)
        return await self._repo.update(article)

    async def clear_publication(self, article: Article) -> Article:
        await self._ensure_settled(article)
        clear_publication(article)
        return await self._repo.update(article)

    async def _ensure_settled(self, article: Article) -> None:
        if await self._repo.being_written([article.id]):
            raise ConflictError(BEING_WRITTEN)

    async def stats(self, query: ArticleStatsQuery) -> ArticleStats:
        counted = await self._repo.count_by_status(query.q)
        return ArticleStats(
            total=sum(count for count, _ in counted.values()),
            total_words=sum(words for _, words in counted.values()),
            by_status={status: counted.get(status, (0, 0))[0] for status in ArticleStatus},
        )

    async def find_dated(self) -> Sequence[Article]:
        return await self._repo.find_dated()

    async def schedule(self, article: Article, at: datetime | None) -> Article:
        """발행하려는 날을 적어 둔다. 그날이 되어도 저절로 올라가지는 않는다."""
        article.scheduled_at = at
        return await self._repo.update(article)

    async def batch_update(self, data: BatchUpdateRequest) -> BatchUpdateResult:
        """여러 글을 한꺼번에 고친다."""
        changes = ArticleUpdate(
            **data.model_dump(include={"category", "status", "tags"}, exclude_none=True)
        )
        ids = list(dict.fromkeys(data.article_ids))
        locked = await self._repo.being_written(ids) if data.status else set()
        result = BatchUpdateResult(updated=0, not_found=[], being_written=sorted(locked))
        for article_id in ids:
            if article_id in locked:
                continue
            article = await self._repo.find_by_id(article_id)
            if article is None:
                result.not_found.append(article_id)
                continue
            await self.update(article, changes)
            result.updated += 1
        return result

    def _write_meta(self, slug: str, changes: dict[str, object]) -> None:
        edited = {key: changes[field] for field, key in META_FIELDS.items() if field in changes}
        if not edited:
            return
        meta = self._fm.read_json(slug, "meta.json")
        meta = meta if isinstance(meta, dict) else {}
        self._fm.write_json(slug, "meta.json", {**meta, **edited})

    async def delete(self, article: Article) -> None:
        if await self._repo.is_running(article.id):
            raise ConflictError("지금 만들고 있는 글입니다. 먼저 생성을 취소해 주세요")
        await self._index.remove(article.id)
        await self._repo.delete(article)
        self._fm.delete_article_dir(article.slug)
