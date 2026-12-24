"""실행 시작만 세고, 읽기는 아무리 많아도 막지 않는지 본다."""

from app.services.start_limiter import StartLimiter

from .conftest import API, RunningApp


async def test_reading_is_never_limited(app: RunningApp) -> None:
    app.limit_starts(StartLimiter(limit=1, window=60))
    article_id = await app.article()
    codes = {
        (await app.client.get(f"{API}/articles/{article_id}")).status_code for _ in range(100)
    }
    assert codes == {200}


async def test_too_many_starts_are_refused_before_anything_changes(app: RunningApp) -> None:
    app.limit_starts(StartLimiter(limit=1, window=60))
    first, second = await app.article("첫 글"), await app.article("둘째 글")
    # 시작하지 못한 요청은 세지 않는다.
    missing = await app.client.post(f"{API}/pipeline/start", json={"article_id": 9999})
    assert missing.status_code == 404
    run_id = (await app.start(first))["data"]["run_id"]

    refused = await app.client.post(f"{API}/pipeline/start", json={"article_id": second})
    assert refused.status_code == 429
    assert 1 <= int(refused.headers["retry-after"]) <= 60
    assert "뒤에 다시 시도해 주세요" in refused.json()["error"]
    assert (await app.get(f"/pipeline/runs?article_id={second}"))["total"] == 0

    # 승인도 CLI 를 부른다. 막혀도 검수를 기다리는 상태는 그대로다.
    approve = await app.client.post(f"{API}/pipeline/runs/{run_id}/approve")
    assert approve.status_code == 429
    assert (await app.run(run_id))["status"] == "paused"


async def test_starting_is_allowed_again_after_the_window(app: RunningApp) -> None:
    app.limit_starts(StartLimiter(limit=1, window=0))
    for topic in ("첫 글", "둘째 글"):
        assert (await app.start(await app.article(topic)))["success"] is True
