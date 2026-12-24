"""서버가 내보내는 시각에 늘 시간대가 있는지, 발행 예정일이 같은 순간을 가리키는지 본다."""

from datetime import UTC, datetime, timedelta

import pytest

from .conftest import API, RunningApp


def _moment(text: str) -> datetime:
    moment = datetime.fromisoformat(text)
    assert moment.tzinfo is not None, text
    return moment


async def test_every_time_says_it_is_utc(app: RunningApp) -> None:
    article_id = await app.article()
    run_id = (await app.start(article_id))["data"]["run_id"]
    article = await app.get(f"/articles/{article_id}")
    log = await app.get(f"/pipeline/runs/{run_id}/log")
    times = [article["created_at"], article["updated_at"], log["run"]["started_at"]]
    times += [event["created_at"] for event in log["events"]]
    assert all(abs(datetime.now(UTC) - _moment(at)) < timedelta(minutes=1) for at in times)


@pytest.mark.parametrize(
    ("sent", "kept"),
    [
        ("2026-06-01T10:00:00+09:00", "2026-06-01T01:00:00Z"),
        ("2026-06-01T01:00:00Z", "2026-06-01T01:00:00Z"),
        # 시간대를 적지 않으면 블로그 시간대로 읽는다.
        ("2026-06-01T10:00:00", "2026-06-01T01:00:00Z"),
    ],
)
async def test_planned_day_keeps_the_same_moment(app: RunningApp, sent: str, kept: str) -> None:
    path = f"{API}/calendar/{await app.article()}/schedule"
    saved = await app.client.put(path, json={"scheduled_at": sent})
    assert saved.json()["data"]["scheduled_at"] == kept
    assert [entry["scheduled_at"] for entry in await app.get("/calendar")] == [kept]

    assert (await app.client.delete(path)).json()["data"]["scheduled_at"] is None
    assert await app.get("/calendar") == []


async def test_planning_a_missing_article_is_not_found(app: RunningApp) -> None:
    path = f"{API}/calendar/9999/schedule"
    body = {"scheduled_at": "2026-06-01T10:00:00"}
    assert (await app.client.put(path, json=body)).status_code == 404
    assert (await app.client.delete(path)).status_code == 404
