import asyncio

from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.types import Message, Receive, Scope, Send

from app.main import create_app
from app.models.article import Article


async def test_article_is_saved_before_the_response_is_sent(
    sessions: async_sessionmaker[AsyncSession],
) -> None:
    app = create_app()
    saved_at_response: list[int] = []

    async def watched(scope: Scope, receive: Receive, send: Send) -> None:
        async def watch(message: Message) -> None:
            if message["type"] == "http.response.start":
                async with sessions() as other_connection:
                    count = await other_connection.scalar(select(func.count(Article.id)))
                    saved_at_response.append(count or 0)
            await send(message)

        await app(scope, receive, watch)

    async with AsyncClient(transport=ASGITransport(app=watched), base_url="http://test") as client:
        for expected in range(1, 4):
            response = await client.post("/api/v1/articles", json={"topic": f"주제 {expected}"})
            assert response.status_code == 201

    assert saved_at_response == [1, 2, 3]


async def test_same_topic_can_be_started_many_times_at_once(
    sessions: async_sessionmaker[AsyncSession],
) -> None:
    async with AsyncClient(
        transport=ASGITransport(app=create_app()), base_url="http://test"
    ) as client:
        responses = await asyncio.gather(
            *(client.post("/api/v1/articles", json={"topic": "같은 주제"}) for _ in range(10))
        )

    assert [response.status_code for response in responses] == [201] * 10
    assert len({response.json()["data"]["slug"] for response in responses}) == 10
