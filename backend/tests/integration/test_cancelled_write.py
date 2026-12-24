"""저장하는 도중에 멈춘 작업이 DB 를 잠근 채 두지 않는지 본다."""

import asyncio
from pathlib import Path
from typing import Any

import aiosqlite
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.engine import open_engine
from app.models.article import Article
from app.models.base import Base


def _article(slug: str) -> Article:
    return Article(slug=slug, topic="취소", title="취소", content_path=slug)


async def test_cancelled_insert_releases_the_write_lock(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    engine = open_engine(f"sqlite+aiosqlite:///{tmp_path / 'blog.db'}", busy_seconds=0.2)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    execute = aiosqlite.Cursor.execute

    async def cancelled_after_insert(self: aiosqlite.Cursor, sql: str, *args: Any) -> Any:
        cursor = await execute(self, sql, *args)
        if sql.startswith("INSERT"):
            raise asyncio.CancelledError
        return cursor

    async def write(slug: str) -> None:
        async with AsyncSession(engine) as session:
            session.add(_article(slug))
            await session.commit()

    with monkeypatch.context() as patch:
        patch.setattr(aiosqlite.Cursor, "execute", cancelled_after_insert)
        stopped = asyncio.create_task(write("stopped"))
        await asyncio.wait([stopped])
    assert stopped.cancelled()

    await write("next")
    await engine.dispose()
