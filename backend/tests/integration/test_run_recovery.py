"""실패 · 취소 · 서버 종료로 멈춘 실행을 멈춘 자리부터 이어 간다."""

import asyncio
from collections.abc import Callable
from typing import Any

from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus
from app.services.run_manager import RunManager

from .conftest import API, SECTIONS, FakeCli, RunningApp

LIMIT = {"mode": "is_error", "match": "섹션 2"}
HANG = {"mode": "hang"}


async def _until(ready: Callable[[], bool]) -> None:
    async with asyncio.timeout(20):
        while not ready():
            await asyncio.sleep(0.02)


async def _start_and_wait_for(
    app: RunningApp, cli: FakeCli, stage: str, article_id: int
) -> tuple[asyncio.Task[dict[str, Any]], int]:
    """그 단계에서 멈춰 있는 실행을 만든다."""
    cli.behave(**{stage: HANG})
    before = cli.calls(stage)
    request = asyncio.create_task(app.start(article_id, auto_gate_one=True))
    await _until(lambda: cli.calls(stage) > before)
    return request, (await app.get("/pipeline/runs/active"))[0]["id"]


async def test_failed_section_is_resumed_without_rewriting(app: RunningApp, cli: FakeCli) -> None:
    cli.behave(section=LIMIT)
    failed = await app.start(await app.article(), auto_gate_one=True)
    run_id = failed["data"]["run_id"]
    assert failed["success"] is False
    assert "섹션 2/3" in failed["error"]
    assert (await app.run(run_id))["error_message"] == failed["error"]

    cli.behave()
    events = await app.resume(run_id)

    assert events[-1]["event_type"] == "gate_pending"
    reused = [e["data"]["reused"] for e in events if "reused" in e["data"]]
    assert reused == [True, False, False]
    assert cli.calls("section") == SECTIONS + 1  # 실패한 한 번만 더
    assert (cli.calls("router"), cli.calls("outliner")) == (1, 1)
    run = await app.run(run_id)
    assert (run["status"], run["retry_count"], run["error_message"]) == ("paused", 1, "")


async def test_cancel_stops_the_cli_and_can_be_resumed(app: RunningApp, cli: FakeCli) -> None:
    request, run_id = await _start_and_wait_for(app, cli, "outliner", await app.article())

    response = await app.client.post(f"{API}/pipeline/runs/{run_id}/cancel")

    assert response.json()["success"] is True
    assert cli.running() == []
    result = await request
    assert result["data"]["events"][-1]["event_type"] == "pipeline_cancelled"
    assert (await app.run(run_id))["status"] == "cancelled"

    cli.behave()
    assert (await app.resume(run_id))[-1]["event_type"] == "gate_pending"
    assert cli.calls("librarian") == 4


async def test_server_stop_leaves_a_run_that_can_be_resumed(app: RunningApp, cli: FakeCli) -> None:
    request, run_id = await _start_and_wait_for(app, cli, "outliner", await app.article())

    await app.runs.shutdown()

    result = await request
    assert result["data"]["events"][-1]["event_type"] == "pipeline_interrupted"
    assert cli.running() == []
    assert (await app.run(run_id))["status"] == "interrupted"


async def test_run_left_by_a_crash_is_found_at_startup(app: RunningApp) -> None:
    article_id = await app.article()
    async with app.sessions() as session:
        run = PipelineRun(
            article_id=article_id,
            status=PipelineStatus.RUNNING,
            current_stage=PipelineStage.ROUTER,
        )
        session.add(run)
        await session.commit()

    await RunManager(app.sessions).recover()

    log = await app.get(f"/pipeline/runs/{run.id}/log")
    assert log["run"]["status"] == "interrupted"
    assert [event["event_type"] for event in log["events"]] == ["pipeline_interrupted"]
    assert (await app.resume(run.id))[-1]["event_type"] == "gate_pending"


async def test_next_article_waits_for_its_turn(app: RunningApp, cli: FakeCli) -> None:
    first, first_id = await _start_and_wait_for(app, cli, "router", await app.article("앞 글"))
    second = asyncio.create_task(app.start(await app.article("뒤 글")))
    active: list[dict[str, Any]] = []
    async with asyncio.timeout(20):
        while len(active) < 2:
            await asyncio.sleep(0.1)
            active = await app.get("/pipeline/runs/active")
    assert {run["status"] for run in active} == {"running", "pending"}

    cli.behave()
    await app.client.post(f"{API}/pipeline/runs/{first_id}/cancel")

    kinds = [event["event_type"] for event in (await second)["data"]["events"]]
    assert kinds[:2] == ["pipeline_queued", "stage_start"]
    assert kinds[-1] == "gate_pending"
    await first


async def test_only_one_of_two_same_requests_is_accepted(app: RunningApp) -> None:
    article_id = await app.article()
    both = await asyncio.gather(app.start(article_id), app.start(article_id))
    assert sorted(result["success"] for result in both) == [False, True]
    assert (await app.get(f"/pipeline/runs?article_id={article_id}"))["total"] == 1


async def test_article_being_written_cannot_be_deleted(app: RunningApp, cli: FakeCli) -> None:
    article_id = await app.article()
    request, run_id = await _start_and_wait_for(app, cli, "router", article_id)
    refused = await app.client.delete(f"{API}/articles/{article_id}")
    assert (refused.status_code, "취소" in refused.json()["error"]) == (409, True)

    await app.client.post(f"{API}/pipeline/runs/{run_id}/cancel")
    await request
    assert (await app.client.delete(f"{API}/articles/{article_id}")).status_code == 200


async def test_only_the_latest_run_can_be_resumed(app: RunningApp, cli: FakeCli) -> None:
    article_id = await app.article()
    cli.behave(router={"mode": "is_error"})
    old, new = [(await app.start(article_id))["data"]["run_id"] for _ in range(2)]
    cli.behave()
    refused = await app.client.post(f"{API}/pipeline/runs/{old}/retry/stream")
    assert (refused.status_code, "더 최근" in refused.json()["error"]) == (409, True)
    assert (await app.resume(new))[-1]["event_type"] == "gate_pending"
