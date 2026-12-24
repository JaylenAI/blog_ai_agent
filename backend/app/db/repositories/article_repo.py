from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from sqlalchemy import ColumnElement, and_, false, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute, load_only

from app.db.repositories.article_search_repo import matching_ids
from app.db.repositories.base import BaseRepository
from app.models.article import Article, ArticleStatus
from app.models.pipeline_run import BUSY_STATUSES, OPEN_STATUSES, PipelineRun, RunKind
from app.schemas.article import ArticleQuery, ArticleSort
from app.utils.search_text import words_of

_NEWEST = (Article.created_at.desc(), Article.id.desc())
_ORDERS: dict[ArticleSort, tuple[ColumnElement[Any], ...]] = {
    ArticleSort.RELEVANCE: _NEWEST,
    ArticleSort.NEWEST: _NEWEST,
    ArticleSort.OLDEST: (Article.created_at.asc(), Article.id.asc()),
    ArticleSort.LONGEST: (Article.word_count.desc(), Article.id.desc()),
    ArticleSort.NAME: (Article.title.collate("NOCASE").asc(), Article.id.desc()),
}


def _has_all(column: InstrumentedAttribute[str], words: Sequence[str]) -> ColumnElement[bool]:
    return and_(*(func.instr(func.lower(column), word) > 0 for word in words))


def _found_by(words: Sequence[str]) -> ColumnElement[bool]:
    """낱말을 모두 담은 글. 찾을 낱말이 없으면 아무 글도 걸리지 않는다."""
    if not words:
        return false()
    # 한 글자는 거의 모든 본문에 들어 있어 찾는 뜻이 없다. 제목과 주제에서만 본다.
    longer = [word for word in words if len(word) > 1]
    if longer:
        return Article.id.in_(matching_ids(longer))
    return or_(_has_all(Article.title, words), _has_all(Article.topic, words))


class ArticleRepository(BaseRepository[Article]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Article)

    async def is_running(self, article_id: int) -> bool:
        stmt = select(PipelineRun.id).where(
            PipelineRun.article_id == article_id, PipelineRun.status.in_(BUSY_STATUSES)
        )
        return (await self._session.scalar(stmt)) is not None

    async def being_written(self, article_ids: Iterable[int]) -> set[int]:
        """만들고 있거나 검수를 기다리는 글. 이런 글의 상태는 실행이 정한다."""
        stmt = select(PipelineRun.article_id).where(
            PipelineRun.article_id.in_(article_ids),
            PipelineRun.kind == RunKind.ARTICLE,
            PipelineRun.status.in_(OPEN_STATUSES),
        )
        return set(await self._session.scalars(stmt))

    async def slugs_starting_with(self, prefix: str) -> set[str]:
        stmt = select(Article.slug).where(Article.slug.startswith(prefix, autoescape=True))
        return set(await self._session.scalars(stmt))

    async def search(self, query: ArticleQuery) -> tuple[Sequence[Article], int]:
        """조건에 맞는 한 쪽과 전체 수."""
        conditions: list[ColumnElement[bool]] = []
        order = _ORDERS[query.sort]
        if query.status:
            conditions.append(Article.status.in_(query.status))
        if query.q.strip():
            words = words_of(query.q)
            conditions.append(_found_by(words))
            if words and query.sort is ArticleSort.RELEVANCE:
                order = (_has_all(Article.title, words).desc(), *order)

        count = select(func.count()).select_from(Article).where(*conditions)
        # 검색할 때만 전체 수를 같은 문장에서 센다. 색인을 두 번 읽지 않는 대신 모든 행을
        # 훑어야 해서, 검색어가 없으면 따로 세는 쪽이 열 배 빠르다.
        total = func.count().over() if query.q.strip() else count.scalar_subquery()
        page = select(Article.id, total).where(*conditions).order_by(*order)
        rows = (
            await self._session.execute(page.offset(query.offset).limit(query.limit))
        ).all()
        if rows:
            return await self._in_order([article_id for article_id, _ in rows]), rows[0][1]
        # 마지막 쪽을 넘어섰으면 몇 편인지는 따로 알려 준다.
        return [], (await self._session.scalar(count) or 0) if query.offset else 0

    async def _in_order(self, article_ids: Sequence[int]) -> Sequence[Article]:
        found = await self._session.scalars(select(Article).where(Article.id.in_(article_ids)))
        by_id = {article.id: article for article in found}
        return [by_id[article_id] for article_id in article_ids if article_id in by_id]

    async def find_dated(self) -> Sequence[Article]:
        """발행 예정일이나 발행일이 있는 글. 날짜순."""
        date = func.coalesce(Article.published_at, Article.scheduled_at)
        stmt = select(Article).where(date.is_not(None)).order_by(date, Article.id)
        return (await self._session.scalars(stmt)).all()

    async def find_for_index(
        self, article_ids: Sequence[int] | None = None
    ) -> Sequence[Article]:
        """색인에 넣을 항목만 담은 글. id 를 주지 않으면 모든 글."""
        columns = (Article.slug, Article.title, Article.topic, Article.category, Article.tags)
        stmt = select(Article).options(load_only(*columns))
        if article_ids is not None:
            stmt = stmt.where(Article.id.in_(article_ids))
        fresh = stmt.execution_options(populate_existing=True)
        return (await self._session.scalars(fresh)).all()

    async def correct_counts(self, article_id: int, counts: Mapping[str, int]) -> None:
        """본문의 숫자만 바로잡는다. 사람이 고친 것이 아니므로 수정한 때는 그대로 둔다."""
        differs = or_(*(getattr(Article, name) != count for name, count in counts.items()))
        await self._session.execute(
            update(Article)
            .where(Article.id == article_id, differs)
            .values(**counts, updated_at=Article.updated_at)
            # 불러 둔 글을 하나씩 훑어 맞추지 않는다. 글이 많으면 그 일이 몇 분씩 걸린다.
            .execution_options(synchronize_session=False)
        )

    async def count_by_status(self, q: str = "") -> dict[ArticleStatus, tuple[int, int]]:
        """상태마다 글 수와 글자 수. 검색어를 주면 찾은 글만 센다."""
        stmt = select(
            Article.status, func.count(), func.coalesce(func.sum(Article.word_count), 0)
        ).group_by(Article.status)
        if q.strip():
            stmt = stmt.where(_found_by(words_of(q)))
        rows = (await self._session.execute(stmt)).all()
        return {status: (count, words) for status, count, words in rows}
