from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Select, column, delete, select, table, text
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.article_search import SEARCH_TABLE, ArticleSearchState
from app.utils.search_text import to_match_query

_SEARCH = table(SEARCH_TABLE, column("rowid"))


@dataclass(frozen=True)
class IndexEntry:
    """색인에 넣을 글 하나. words 는 이미 색인용으로 자른 글자다."""

    article_id: int
    words: str
    signature: str


class ArticleSearchRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def signature_of(self, article_id: int) -> str | None:
        stmt = select(ArticleSearchState.signature).where(
            ArticleSearchState.article_id == article_id
        )
        signature: str | None = await self._session.scalar(stmt)
        return signature

    async def signatures(self) -> dict[int, str]:
        rows = await self._session.execute(
            select(ArticleSearchState.article_id, ArticleSearchState.signature)
        )
        return {article_id: signature for article_id, signature in rows}

    async def put(self, entries: Sequence[IndexEntry]) -> None:
        if not entries:
            return
        await self._session.execute(
            text(
                f"INSERT OR REPLACE INTO {SEARCH_TABLE}(rowid, words)"
                " VALUES (:article_id, :words)"
            ),
            [{"article_id": e.article_id, "words": e.words} for e in entries],
        )
        stmt = insert(ArticleSearchState)
        await self._session.execute(
            stmt.on_conflict_do_update(
                index_elements=[ArticleSearchState.article_id],
                set_={"signature": stmt.excluded.signature},
            ),
            [{"article_id": e.article_id, "signature": e.signature} for e in entries],
        )

    async def clear(self) -> None:
        await self._session.execute(
            text(f"INSERT INTO {SEARCH_TABLE}({SEARCH_TABLE}) VALUES ('delete-all')")
        )
        await self._session.execute(delete(ArticleSearchState))

    async def remove(self, article_ids: Iterable[int]) -> None:
        ids = list(article_ids)
        await self._session.execute(delete(_SEARCH).where(_SEARCH.c.rowid.in_(ids)))
        await self._session.execute(
            delete(ArticleSearchState).where(ArticleSearchState.article_id.in_(ids))
        )


def matching_ids(words: Sequence[str]) -> Select[Any]:
    """낱말을 모두 담은 글의 id."""
    found = text(f"{SEARCH_TABLE} MATCH :words").bindparams(words=to_match_query(words))
    return select(_SEARCH.c.rowid).where(found)
