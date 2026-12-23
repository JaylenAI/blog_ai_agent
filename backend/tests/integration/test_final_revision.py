"""최종 검수에서 적은 수정 요청을 본문에 반영하고 다시 검수를 기다린다."""

from typing import Any

import pytest

from app.utils.markdown import split_sections

from .conftest import API, SECTIONS, FakeCli, RunningApp, events_of

REWRITTEN = "편집을 거친 문장입니다."
REQUEST = "예시를 하나 더 넣어 주세요"


async def _waiting(app: RunningApp) -> tuple[int, int]:
    """최종 검수를 기다리는 글과 실행."""
    article_id = await app.article()
    run_id = (await app.start(article_id, auto_gate_one=True))["data"]["run_id"]
    return article_id, run_id


async def _body(app: RunningApp, article_id: int) -> str:
    return (await app.client.get(f"{API}/articles/{article_id}/content")).text


async def _ask(app: RunningApp, run_id: int, **body: object) -> list[dict[str, Any]]:
    path = f"{API}/pipeline/runs/{run_id}/reject-and-revise/stream"
    return events_of((await app.client.post(path, json={"feedback": REQUEST, **body})).text)


async def test_only_chosen_sections_change(app: RunningApp, cli: FakeCli) -> None:
    article_id, run_id = await _waiting(app)

    events = await _ask(app, run_id, sections=[2])

    assert (events[-1]["event_type"], events[-1]["stage"]) == ("gate_pending", "gate_two")
    assert REQUEST in cli.prompts("rewriter")[-1]
    changed = [REWRITTEN in section for section in split_sections(await _body(app, article_id))]
    assert changed == [False, True, False]
    report = await app.get(f"/articles/{article_id}/validations")
    assert report["revision"] == {"request": REQUEST, "sections": [2], "kept_reason": ""}
    assert report["outdated"] is False
    assert len(await app.get(f"/articles/{article_id}/versions")) == 1


async def test_every_section_is_asked_when_none_is_chosen(app: RunningApp, cli: FakeCli) -> None:
    _, run_id = await _waiting(app)
    await _ask(app, run_id)
    assert cli.calls("rewriter") == SECTIONS


async def test_failed_revision_keeps_the_body_and_says_why(app: RunningApp, cli: FakeCli) -> None:
    article_id, run_id = await _waiting(app)
    before = await _body(app, article_id)
    reviews = cli.calls("validator")
    cli.behave(rewriter={"mode": "is_error"})

    events = await _ask(app, run_id, sections=[1])

    assert events[-1]["event_type"] == "gate_pending"
    assert await _body(app, article_id) == before
    report = await app.get(f"/articles/{article_id}/validations")
    assert (report["revision"]["sections"], len(report["validations"]) > 0) == ([], True)
    assert "섹션 1" in report["revision"]["kept_reason"]
    # 바뀐 것이 없으면 다시 검증하지 않는다.
    assert cli.calls("validator") == reviews


async def test_request_at_the_first_gate_does_not_reach_the_body(
    app: RunningApp, cli: FakeCli
) -> None:
    run_id = (await app.start(await app.article()))["data"]["run_id"]
    await _ask(app, run_id)
    await app.approve(run_id)
    assert cli.calls("rewriter") == 0


@pytest.mark.parametrize("sections", [[0], [SECTIONS + 1]])
async def test_unknown_section_is_refused(app: RunningApp, sections: list[int]) -> None:
    _, run_id = await _waiting(app)
    path = f"{API}/pipeline/runs/{run_id}/reject-and-revise/stream"
    response = await app.client.post(path, json={"feedback": REQUEST, "sections": sections})
    assert response.status_code == 422
    assert (await app.run(run_id))["status"] == "paused"


async def test_edited_body_makes_the_review_outdated(app: RunningApp) -> None:
    article_id, _ = await _waiting(app)
    body = await _body(app, article_id)
    path = f"{API}/articles/{article_id}/content"

    await app.client.put(path, json={"content": f"{body}\n\n직접 고친 문장입니다."})
    assert (await app.get(f"/articles/{article_id}/validations"))["outdated"] is True

    await app.client.put(path, json={"content": body})
    assert (await app.get(f"/articles/{article_id}/validations"))["outdated"] is False
