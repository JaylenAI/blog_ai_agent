"""본문을 바꾸는 길마다 앞 본문이 버전으로 남는지 확인한다."""

from .conftest import FakeCli, RunningApp

WRITTEN_BY_HAND = "# 사람이 쓴 본문\n\n다시 만들어도 사라지면 안 된다."


async def _bodies(app: RunningApp, article_id: int) -> list[str]:
    """남아 있는 버전의 본문. 새것부터."""
    root = f"/api/v1/articles/{article_id}/versions"
    versions = await app.get(f"/articles/{article_id}/versions")
    return [(await app.client.get(f"{root}/{v['version_id']}")).text for v in versions]


async def _save(app: RunningApp, article_id: int, content: str, continues: str = "") -> str:
    path = f"/api/v1/articles/{article_id}/content"
    response = await app.client.put(path, json={"content": content, "continues": continues})
    assert response.status_code == 200
    return response.json()["data"]["revision"]


async def test_making_an_article_again_keeps_the_previous_body(
    app: RunningApp, cli: FakeCli
) -> None:
    article_id = await app.article()
    await _save(app, article_id, WRITTEN_BY_HAND)
    assert await _bodies(app, article_id) == []

    await app.start(article_id, auto_gate_one=True)

    assert WRITTEN_BY_HAND in await _bodies(app, article_id)


async def test_saving_the_same_body_adds_no_version(app: RunningApp) -> None:
    article_id = await app.article()
    for content in ("# 하나", "# 둘", "# 둘"):
        await _save(app, article_id, content)
    assert await _bodies(app, article_id) == ["# 하나"]


async def test_saving_on_and_on_is_one_edit(app: RunningApp) -> None:
    article_id = await app.article()
    await _save(app, article_id, "# 처음")
    revision = await _save(app, article_id, "# 고침")
    revision = await _save(app, article_id, "# 고침 둘", continues=revision)
    await _save(app, article_id, "# 고침 셋", continues=revision)
    assert await _bodies(app, article_id) == ["# 처음"]


async def test_a_body_changed_meanwhile_is_kept(app: RunningApp) -> None:
    article_id = await app.article()
    mine = await _save(app, article_id, "# 내 것")
    await _save(app, article_id, "# 그사이 바뀐 것")
    await _save(app, article_id, "# 내 것 이어서", continues=mine)
    assert await _bodies(app, article_id) == ["# 그사이 바뀐 것", "# 내 것"]
