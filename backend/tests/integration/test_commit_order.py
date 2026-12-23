import asyncio
from collections.abc import AsyncGenerator
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from starlette.types import Message, Receive, Scope, Send

from app import dependencies
from app.main import create_app
from app.models.article import Article
from app.models.base import Base

SessionFactory = async_sessionmaker


@pytest.fixture
async def file_db(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[SessionFactory, None]:
    """요청마다 연결이 다른 실제 상황을 만들려고 파일 DB 를 쓴다."""
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'blog.db'}")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(dependencies, "async_session_factory", factory)
    yield factory
    await engine.dispose()


async def test_article_is_saved_before_the_response_is_sent(file_db: SessionFactory) -> None:
    app = create_app()
    saved_at_response: list[int] = []

    async def watched(scope: Scope, receive: Receive, send: Send) -> None:
        async def watch(message: Message) -> None:
            if message["type"] == "http.response.start":
                async with file_db() as other_connection:
                    count = await other_connection.scalar(select(func.count(Article.id)))
                    saved_at_response.append(count or 0)
            await send(message)

        await app(scope, receive, watch)

    async with AsyncClient(transport=ASGITransport(app=watched), base_url="http://test") as client:
        for expected in range(1, 4):
            response = await client.post("/api/v1/articles", json={"topic": f"주제 {expected}"})
            assert response.status_code == 201

    assert saved_at_response == [1, 2, 3]


async def test_same_topic_can_be_started_many_times_at_once(file_db: SessionFactory) -> None:
    async with AsyncClient(
        transport=ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        responses = await asyncio.gather(
            *(client.post("/api/v1/articles", json={"topic": "같은 주제"}) for _ in range(10))
        )

    assert [response.status_code for response in responses] == [201] * 10
    assert len({response.json()["data"]["slug"] for response in responses}) == 10
