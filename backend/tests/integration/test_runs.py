"""글 한 편이 두 번의 검수를 거쳐 끝까지 가는 길."""

import pytest

from app.pipeline.sources import RESEARCH_SOURCES

from .conftest import API, SECTIONS, FakeCli, RunningApp, events_of


def _kinds(events: list[dict]) -> list[tuple[str, str]]:
    return [(event["event_type"], event["stage"]) for event in events]


async def test_article_goes_through_both_gates(app: RunningApp) -> None:
    article_id = await app.article()

    first = await app.start(article_id)
    run_id = first["data"]["run_id"]
    assert first["success"] is True
    assert _kinds(first["data"]["events"])[-1] == ("gate_pending", "gate_one")
    assert [run["id"] for run in await app.get("/pipeline/runs/active")] == [run_id]

    second = await app.approve(run_id)
    assert _kinds(second["data"]["events"])[-1] == ("gate_pending", "gate_two")
    # 화면은 검수 대기를 받자마자 검증 결과를 묻는다. 그때 이미 있어야 한다.
    assert (await app.get(f"/articles/{article_id}/validations"))["summary"]["total"] > 0

    last = await app.approve(run_id)
    assert _kinds(last["data"]["events"])[-1][0] == "pipeline_complete"
    run = await app.run(run_id)
    assert run["status"] == "completed"
    assert run["duration_seconds"] == pytest.approx(sum(run["stage_durations"].values()), abs=0.01)
    assert await app.get("/pipeline/runs/active") == []

    article = await app.get(f"/articles/{article_id}")
    assert article["section_count"] == SECTIONS
    assert article["word_count"] > 0


async def test_first_gate_can_be_skipped_but_not_the_second(app: RunningApp) -> None:
    result = await app.start(await app.article(), auto_gate_one=True)
    waiting = [kind for kind in _kinds(result["data"]["events"]) if kind[0] == "gate_pending"]
    assert waiting == [("gate_pending", "gate_two")]


async def test_sections_are_reported_one_by_one(app: RunningApp) -> None:
    result = await app.start(await app.article(), auto_gate_one=True)
    progress = [
        event["data"]
        for event in result["data"]["events"]
        if event["event_type"] == "stage_progress" and "section_heading" in event["data"]
    ]
    assert [(p.get("status"), p["completed_sections"]) for p in progress] == [
        step for n in range(SECTIONS) for step in (("writing", n), (None, n + 1))
    ]


async def test_failed_source_is_told_apart_from_an_empty_one(
    app: RunningApp, cli: FakeCli
) -> None:
    cli.behave(librarian={"mode": "is_error", "match": "GitHub Librarian"})
    result = await app.start(await app.article())
    found = {
        event["data"]["source"]: event["data"]
        for event in result["data"]["events"]
        if event["event_type"] == "stage_progress" and event["stage"] == "researcher"
    }
    assert set(found) == {source.id for source in RESEARCH_SOURCES}
    assert found["github"]["error"]
    assert found["official"]["error"] == ""
    assert found["official"]["count"] > 0


async def test_finished_stage_says_how_long_it_took(app: RunningApp) -> None:
    result = await app.start(await app.article())
    run = await app.run(result["data"]["run_id"])
    told = {
        event["stage"]: event["data"]["stage_seconds"]
        for event in result["data"]["events"]
        if event["event_type"] == "stage_complete"
    }
    assert set(told) == {"router", "researcher", "outliner"}
    assert told.items() <= run["stage_durations"].items()


async def test_guide_lists_what_the_pipeline_really_uses(app: RunningApp) -> None:
    guide = await app.get("/pipeline/guide")
    assert [source["id"] for source in guide["sources"]] == [s.id for s in RESEARCH_SOURCES]
    result = await app.start(await app.article(), auto_gate_one=True)
    checked = await app.get(f"/pipeline/runs/{result['data']['run_id']}/validations")
    rules = [check for check in guide["checks"] if check["by"] == "rule"]
    assert 0 < len(rules) < len(guide["checks"])
    assert len(checked["validations"]) >= len(rules)


async def test_every_event_is_kept_in_order(app: RunningApp) -> None:
    run_id = (await app.start(await app.article()))["data"]["run_id"]
    log = await app.get(f"/pipeline/runs/{run_id}/log")
    ids = [event["id"] for event in log["events"]]
    assert ids == sorted(set(ids))
    assert {event["data"]["run_id"] for event in log["events"]} == {run_id}
    assert log["run"]["status"] == "paused"


async def test_listening_continues_after_the_last_event(app: RunningApp) -> None:
    run_id = (await app.start(await app.article()))["data"]["run_id"]
    ids = [event["id"] for event in (await app.get(f"/pipeline/runs/{run_id}/log"))["events"]]
    path = f"{API}/pipeline/runs/{run_id}/events"

    asked = await app.client.get(path, params={"after": ids[3]})
    assert [event["id"] for event in events_of(asked.text)] == ids[4:]

    by_browser = await app.client.get(path, headers={"Last-Event-ID": str(ids[-2])})
    assert [event["id"] for event in events_of(by_browser.text)] == ids[-1:]


async def test_revision_request_reaches_the_new_outline(app: RunningApp, cli: FakeCli) -> None:
    run_id = (await app.start(await app.article()))["data"]["run_id"]
    path = f"{API}/pipeline/runs/{run_id}/reject-and-revise/stream"

    response = await app.client.post(path, json={"feedback": "비교 섹션을 넣어 주세요"})

    events = events_of(response.text)
    assert "비교 섹션을 넣어 주세요" in cli.prompts("outliner")[-1]
    assert _kinds(events)[-1] == ("gate_pending", "gate_one")
    assert "피드백 반영" in events[-1]["data"]["outline"][0]["key_points"][0]
    assert cli.calls("router") == 1
    assert (await app.client.post(path, json={"feedback": ""})).status_code == 422


async def test_checking_again_keeps_the_waiting_gate(app: RunningApp) -> None:
    article_id = await app.article()
    run_id = (await app.start(article_id, auto_gate_one=True))["data"]["run_id"]

    response = await app.client.post(
        f"{API}/pipeline/validate-only/stream", json={"article_id": article_id}
    )

    events = events_of(response.text)
    assert _kinds(events)[-1][0] == "pipeline_complete"
    again = events[-1]["data"]["run_id"]
    assert again != run_id
    assert (await app.run(run_id))["status"] == "paused"
    shown = await app.get(f"/articles/{article_id}/validations")
    assert shown == await app.get(f"/pipeline/runs/{again}/validations")


async def test_requests_that_do_not_fit_are_refused_with_a_reason(app: RunningApp) -> None:
    article_id = await app.article()
    run_id = (await app.start(article_id))["data"]["run_id"]

    async def refused(path: str, **body: object) -> tuple[int, str]:
        response = await app.client.post(f"{API}/pipeline{path}", json=body)
        return response.status_code, response.json()["error"]

    assert await refused("/start", article_id=9999) == (404, "글을 찾을 수 없습니다")
    assert await refused("/runs/9999/approve") == (404, "실행 기록을 찾을 수 없습니다")
    code, reason = await refused("/start", article_id=article_id)
    assert (code, "검수를 기다리는 글" in reason) == (409, True)
    code, reason = await refused(f"/runs/{run_id}/retry/stream")
    assert (code, "멈춘 실행만" in reason) == (409, True)

    assert (await app.client.post(f"{API}/pipeline/runs/{run_id}/reject")).status_code == 200
    assert (await app.run(run_id))["status"] == "cancelled"
    assert (await refused(f"/runs/{run_id}/reject"))[0] == 409
    assert (await refused(f"/runs/{run_id}/cancel"))[0] == 400


@pytest.mark.parametrize("limit", [0, 101])
async def test_run_list_has_a_size_limit(app: RunningApp, limit: int) -> None:
    response = await app.client.get(f"{API}/pipeline/runs", params={"limit": limit})
    assert response.status_code == 422


async def test_run_list_is_paged_and_filtered(app: RunningApp) -> None:
    runs = [(await app.start(await app.article(f"주제 {n}")))["data"]["run_id"] for n in range(2)]

    async def listed(**query: object) -> tuple[list[int], int]:
        found = (await app.client.get(f"{API}/pipeline/runs", params=query)).json()["data"]
        return [run["id"] for run in found["items"]], found["total"]

    assert await listed() == (runs[::-1], 2)
    assert await listed(limit=1, page=2) == (runs[:1], 2)
    assert await listed(page=9) == ([], 2)
    assert await listed(status=["paused", "failed"]) == (runs[::-1], 2)
    assert await listed(status="completed") == ([], 0)
    assert await listed(kind="validation") == ([], 0)

    newest = (await app.get("/pipeline/runs"))["items"][0]
    article = await app.get(f"/articles/{newest['article_id']}")
    assert newest["article_title"] == article["title"]
    assert await listed(article_id=newest["article_id"]) == (runs[1:], 1)


async def test_only_the_latest_stopped_run_is_resumable(app: RunningApp) -> None:
    article_id = await app.article()
    for _ in range(2):
        run_id = (await app.start(article_id))["data"]["run_id"]
        waiting = (await app.get("/pipeline/runs"))["items"]
        assert waiting[0]["resumable"] is False
        await app.client.post(f"{API}/pipeline/runs/{run_id}/reject")

    stopped = (await app.get("/pipeline/runs"))["items"]
    assert [run["resumable"] for run in stopped] == [True, False]
