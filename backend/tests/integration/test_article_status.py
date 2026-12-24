"""글의 상태가 실행을 따라가고, 그 밖에는 사람이 정하는지 실제 API 로 본다."""

import asyncio

import pytest

from app.models.article import Article
from app.models.pipeline_run import PipelineRun
from app.services import run_manager
from app.services.article_status import follow_run

from .conftest import API, FakeCli, RunningApp

POST_URL = "https://me.tistory.com/entry/첫-글"


async def _status(app: RunningApp, article_id: int) -> str:
    return str((await app.get(f"/articles/{article_id}"))["status"])


async def _finished(app: RunningApp) -> int:
    article_id = await app.article()
    run = await app.start(article_id, auto_gate_one=True)
    await app.approve(run["data"]["run_id"])
    return article_id


async def test_status_follows_every_stage(
    app: RunningApp, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[str] = []

    def watch(article: Article, run: PipelineRun) -> None:
        follow_run(article, run)
        if article.status.value not in seen:
            seen.append(article.status.value)

    monkeypatch.setattr(run_manager, "follow_run", watch)
    article_id = await app.article()
    run_id = (await app.start(article_id))["data"]["run_id"]
    assert await _status(app, article_id) == "gate_one"
    await app.approve(run_id)
    assert await _status(app, article_id) == "review"
    await app.approve(run_id)
    assert await _status(app, article_id) == "ready"
    assert seen == [
        "researching", "outlining", "gate_one", "generating", "validating", "review", "ready"
    ]
    assert (await app.get("/articles/stats"))["by_status"]["ready"] == 1


async def test_failed_and_cancelled_runs(app: RunningApp, cli: FakeCli) -> None:
    article_id = await app.article()
    cli.behave(outliner={"mode": "fail"})
    run_id = (await app.get(f"/pipeline/runs/{await _start(app, article_id)}"))["id"]
    assert await _status(app, article_id) == "failed"
    cli.behave()
    await app.resume(run_id)
    assert await _status(app, article_id) == "gate_one"
    await app.client.post(f"{API}/pipeline/runs/{run_id}/cancel")
    assert await _status(app, article_id) == "draft"


async def _start(app: RunningApp, article_id: int) -> int:
    await app.start(article_id)
    return int((await app.get("/pipeline/runs"))["items"][0]["id"])


async def test_only_the_run_decides_while_an_article_is_being_written(app: RunningApp) -> None:
    writing = await app.article("검수를 기다리는 글")
    await app.start(writing)
    free = await app.article("다른 글")

    refused = await app.client.patch(f"{API}/articles/{writing}", json={"status": "published"})
    assert refused.status_code == 409
    url = {"url": POST_URL}
    assert (
        await app.client.put(f"{API}/articles/{writing}/publication", json=url)
    ).status_code == 409
    batch = await app.client.post(
        f"{API}/settings/batch-update", json={"article_ids": [writing, free], "status": "ready"}
    )
    assert batch.json()["data"] == {"updated": 1, "not_found": [], "being_written": [writing]}
    assert await _status(app, writing) == "gate_one"

    chosen = await app.client.patch(f"{API}/articles/{free}", json={"status": "generating"})
    assert chosen.status_code == 422


async def test_publication_is_recorded_and_cleared(app: RunningApp) -> None:
    article_id = await _finished(app)
    path = f"{API}/articles/{article_id}/publication"

    encoded = "https://me.tistory.com/entry/%EC%B2%AB-%EA%B8%80"
    article = (await app.client.put(path, json={"url": encoded})).json()["data"]["article"]
    assert (article["status"], article["published_url"]) == ("published", POST_URL)
    first_day = article["published_at"]

    await asyncio.sleep(0.01)
    moved = await app.client.put(path, json={"url": "https://me.tistory.com/7"})
    assert moved.json()["data"]["article"]["published_at"] == first_day

    # 다시 쓰다가 취소하면 발행 완료로 돌아온다.
    run_id = (await app.start(article_id))["data"]["run_id"]
    await app.client.post(f"{API}/pipeline/runs/{run_id}/cancel")
    assert await _status(app, article_id) == "published"

    cleared = (await app.client.delete(path)).json()["data"]["article"]
    assert (cleared["status"], cleared["published_url"]) == ("ready", "")
    assert cleared["published_at"] is None


@pytest.mark.parametrize(
    ("url", "message"),
    [
        ("my blog", "형식이 올바르지 않습니다"),
        ("ftp://a.b/c", "http 나 https"),
        ("https://me.tistory.com/", "블로그 첫 화면이 아니라"),
        ("https://me.tistory.com/manage/posts", "관리 화면이 아니라"),
        ("https://me.tistory.com/entry/" + "a" * 500, "500자까지"),
    ],
)
async def test_publication_refuses_other_addresses(
    app: RunningApp, url: str, message: str
) -> None:
    article_id = await app.article()
    response = await app.client.put(
        f"{API}/articles/{article_id}/publication", json={"url": url}
    )
    assert response.status_code == 422
    assert message in response.json()["error"]
    assert await _status(app, article_id) == "draft"
