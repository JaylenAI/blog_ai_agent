"""검증 기준에 못 미친 본문을 스스로 고쳐 쓰고, 나아졌을 때만 받아들인다."""

from typing import Any

import pytest

from app.config import settings

from .conftest import SECTIONS, FakeCli, RunningApp

REWRITTEN = "편집을 거친 문장입니다."


@pytest.fixture(autouse=True)
def rewrites_on(monkeypatch: pytest.MonkeyPatch, app: RunningApp) -> None:
    monkeypatch.setattr(settings, "max_rewrites", 2)


async def _written(app: RunningApp, article_id: int) -> tuple[str, dict[str, Any]]:
    response = await app.client.get(f"/api/v1/articles/{article_id}/content")
    return response.text, await app.get(f"/articles/{article_id}/validations")


async def test_weak_article_is_rewritten_and_the_original_is_kept(
    app: RunningApp, cli: FakeCli
) -> None:
    cli.behave(validator={"weak": [2]})
    article_id = await app.article()

    await app.start(article_id, auto_gate_one=True)

    body, report = await _written(app, article_id)
    assert REWRITTEN in body
    assert "```mermaid" in body
    assert report["rewrite"]["score_after"] > report["rewrite"]["score_before"]
    assert 2 in report["rewrite"]["sections"]
    [version] = await app.get(f"/articles/{article_id}/versions")
    path = f"/api/v1/articles/{article_id}/versions/{version['version_id']}"
    assert REWRITTEN not in (await app.client.get(path)).text


@pytest.mark.parametrize("behaviour", [{"lose": "heading"}, {"mode": "is_error"}])
async def test_unusable_rewrite_leaves_the_article_as_it_was(
    app: RunningApp, cli: FakeCli, behaviour: dict[str, str]
) -> None:
    cli.behave(validator={"weak": [2]}, rewriter=behaviour)
    article_id = await app.article()

    result = await app.start(article_id, auto_gate_one=True)

    body, report = await _written(app, article_id)
    assert result["success"] is True
    assert REWRITTEN not in body
    assert report["rewrite"]["sections"] == []
    assert report["rewrite"]["kept_reason"]
    assert await app.get(f"/articles/{article_id}/versions") == []


async def test_no_rewrite_without_a_model_review(app: RunningApp, cli: FakeCli) -> None:
    cli.behave(validator={"mode": "is_error"})
    article_id = await app.article()
    await app.start(article_id, auto_gate_one=True)
    assert cli.calls("rewriter") == 0
    assert (await _written(app, article_id))[1]["rewrite"] is None


async def test_revalidation_does_not_touch_the_body(app: RunningApp, cli: FakeCli) -> None:
    cli.behave(validator={"weak": [2]})
    article_id = await app.article()
    run_id = (await app.start(article_id, auto_gate_one=True))["data"]["run_id"]
    await app.client.post(f"/api/v1/pipeline/runs/{run_id}/cancel")
    before, _ = await _written(app, article_id)
    calls = cli.calls("rewriter")

    cli.behave(validator={"weak": [1, 2, 3], "rounds": 9})
    await app.client.post(
        "/api/v1/pipeline/validate-only/stream", json={"article_id": article_id}
    )

    after, report = await _written(app, article_id)
    assert after == before
    assert (cli.calls("rewriter"), report["rewrite"]) == (calls, None)


async def test_each_round_asks_only_for_sections_that_failed(
    app: RunningApp, cli: FakeCli
) -> None:
    await app.start(await app.article(), auto_gate_one=True)
    assert 0 < cli.calls("rewriter") <= SECTIONS * settings.max_rewrites
