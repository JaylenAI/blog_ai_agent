"""실패한 요청에는 늘 {success, error} 모양으로 사람이 읽을 수 있는 이유가 오는지 본다."""

import re

import pytest
from httpx import ASGITransport, AsyncClient, Response

from app.services.article_service import ArticleService

from .conftest import API, RunningApp

ARTICLE = f"{API}/articles/9999"
RUN = f"{API}/pipeline/runs/9999"


def _reason(response: Response, status: int) -> str:
    body = response.json()
    assert (response.status_code, body["success"]) == (status, False), body
    assert "detail" not in body
    assert re.search("[가-힣]", body["error"]), body
    return str(body["error"])


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", ARTICLE, None),
        ("PATCH", ARTICLE, {"title": "제목"}),
        ("DELETE", ARTICLE, None),
        ("GET", f"{ARTICLE}/content", None),
        ("PUT", f"{ARTICLE}/content", {"content": "본문"}),
        ("GET", f"{ARTICLE}/images", None),
        ("GET", f"{ARTICLE}/versions", None),
        ("GET", f"{ARTICLE}/validations", None),
        ("GET", f"{ARTICLE}/publish-kit", None),
        ("GET", RUN, None),
        ("GET", f"{RUN}/log", None),
        ("GET", f"{RUN}/validations", None),
        ("GET", f"{API}/formats/no-such", None),
        ("DELETE", f"{API}/webhooks/9999", None),
        ("GET", f"{API}/no-such", None),
    ],
)
async def test_missing_things_are_not_found(
    app: RunningApp, method: str, path: str, body: dict | None
) -> None:
    _reason(await app.client.request(method, path, json=body), 404)


@pytest.mark.parametrize(
    "body", [{}, {"content": ""}, {"content": 123}, {"content": "가" * 200_001}, [1]]
)
async def test_wrong_content_is_refused(app: RunningApp, body: object) -> None:
    path = f"{API}/articles/{await app.article()}/content"
    _reason(await app.client.put(path, json=body), 422)
    assert (await app.client.get(path)).status_code == 204


async def test_unknown_format_is_refused(app: RunningApp) -> None:
    created = await app.client.post(f"{API}/articles", json={"topic": "주제", "format_id": "x"})
    assert "글 형식" in _reason(created, 422)

    article_id = await app.article()
    start = {"article_id": article_id, "format_id": "x"}
    _reason(await app.client.post(f"{API}/pipeline/start", json=start), 422)
    assert (await app.get(f"/pipeline/runs?article_id={article_id}"))["total"] == 0


async def test_counted_values_cannot_be_written(app: RunningApp) -> None:
    path = f"{API}/articles/{await app.article()}"
    changes = {"title": None, "category": "AI", "word_count": 99_999}
    article = (await app.client.patch(path, json=changes)).json()["data"]
    assert (article["title"], article["category"], article["word_count"]) == ("주제", "AI", 0)


async def test_unexpected_errors_hide_the_cause(
    app: RunningApp, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def broken(self: ArticleService) -> None:
        raise ValueError("internal secret")

    monkeypatch.setattr(ArticleService, "stats", broken)
    transport = ASGITransport(app=app.api, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reason = _reason(await client.get(f"{API}/articles/stats"), 500)
    assert "secret" not in reason
