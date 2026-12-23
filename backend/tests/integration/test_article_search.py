"""제목과 본문 검색이 글이 바뀔 때마다 따라오는지 실제 API 로 본다."""

from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import text

from app.services.article_index import ArticleIndex
from app.utils.file_manager import FileManager
from tests.integration.conftest import API, RunningApp


async def _topics(app: RunningApp, **query: object) -> list[str]:
    found = (await app.client.get(f"{API}/articles", params=query)).json()["data"]
    assert found["total"] == len(found["items"])
    return [item["topic"] for item in found["items"]]


async def _write(app: RunningApp, article_id: int, content: str) -> None:
    await app.client.put(f"{API}/articles/{article_id}/content", json={"content": content})


async def test_finds_words_in_titles_and_bodies(app: RunningApp) -> None:
    body = await app.article("캐시 전략")
    await app.article("레디스 입문")
    await _write(app, body, "# 캐시\n\n레디스는 C++ 이 아니라 C 로 만들었다.\n")

    # 제목에 있는 글이 먼저 나온다.
    assert await _topics(app, q="레디스") == ["레디스 입문", "캐시 전략"]
    assert await _topics(app, q="디스") == ["레디스 입문", "캐시 전략"]
    assert await _topics(app, q="c++") == ["캐시 전략"]
    assert await _topics(app, q="레디스 캐시") == ["캐시 전략"]
    assert await _topics(app, q='"레디스" OR (') == []
    assert await _topics(app, q="!!!") == []


async def test_index_follows_every_change(app: RunningApp) -> None:
    article = await app.article("처음 주제")
    await _write(app, article, "옛날본문 입니다.")
    await _write(app, article, "새로운본문 입니다.")
    assert await _topics(app, q="옛날본문") == []
    assert await _topics(app, q="새로운본문") == ["처음 주제"]

    await app.client.patch(f"{API}/articles/{article}", json={"title": "바뀐제목"})
    assert await _topics(app, q="바뀐제목") == ["처음 주제"]

    await app.client.delete(f"{API}/articles/{article}")
    assert await _topics(app, q="새로운본문") == []


async def test_finished_run_is_searchable(app: RunningApp) -> None:
    article = await app.article("실행 시험")
    await app.start(article, auto_gate_one=True)
    content = (await app.client.get(f"{API}/articles/{article}/content")).text
    word = max(content.split(), key=len)
    assert await _topics(app, q=word) == ["실행 시험"]


async def test_sync_picks_up_files_edited_outside(app: RunningApp, tmp_path: Path) -> None:
    article = await app.article("바깥 수정")
    files = FileManager(tmp_path / "sisyphus")
    slug = (await app.get(f"/articles/{article}"))["slug"]
    body = "## 하나\n손으로고친본문\n## 둘\n끝"
    files.write_text(slug, "final.md", body)

    async with app.sessions() as session:
        assert await ArticleIndex(session, files).sync() == 1
        assert await ArticleIndex(session, files).sync() == 0
    assert await _topics(app, q="손으로고친") == ["바깥 수정"]
    found = await app.get(f"/articles/{article}")
    assert (found["word_count"], found["section_count"]) == (len(body), 2)


async def test_sync_drops_articles_deleted_from_the_database(
    app: RunningApp, tmp_path: Path
) -> None:
    await app.article("남는 글")
    gone = await app.article("사라질 글")
    async with app.sessions() as session:
        await session.execute(text(f"DELETE FROM articles WHERE id = {gone}"))
        await session.commit()
        await ArticleIndex(session, FileManager(tmp_path / "sisyphus")).sync()
    assert await _topics(app, q="사라질") == []
    assert await _topics(app, q="남는") == ["남는 글"]


async def test_filters_sorts_and_counts(app: RunningApp) -> None:
    ids = [await app.article(topic) for topic in ("나 글", "가 글", "다 글")]
    await app.client.patch(f"{API}/articles/{ids[0]}", json={"status": "published"})

    assert await _topics(app, status="published") == ["나 글"]
    assert await _topics(app, status=["draft", "failed"]) == ["다 글", "가 글"]
    assert await _topics(app, sort="name") == ["가 글", "나 글", "다 글"]
    assert await _topics(app, sort="oldest") == ["나 글", "가 글", "다 글"]

    stats = await app.get("/articles/stats")
    assert (stats["total"], stats["by_status"]["draft"], stats["by_status"]["failed"]) == (3, 2, 0)


async def test_counts_follow_the_search(app: RunningApp) -> None:
    short = await app.article("도커 짧은 글")
    long = await app.article("도커 긴 글")
    await app.article("다른 글")
    await _write(app, short, "짧다")
    await _write(app, long, "길다 " * 50)

    assert await _topics(app, sort="longest") == ["도커 긴 글", "도커 짧은 글", "다른 글"]
    assert (await app.get("/articles/stats?q=도커"))["by_status"]["draft"] == 2
    assert (await app.get("/articles/stats?q=!!!"))["total"] == 0


async def test_every_hit_shows_why_it_was_found(app: RunningApp) -> None:
    article = await app.article("제목에 없는 말")
    await app.client.patch(f"{API}/articles/{article}", json={"tags": ["쿠버네티스"]})
    [found] = (await app.get("/articles?q=쿠버네티스"))["items"]
    assert "#쿠버네티스" in found["excerpt"]


@pytest.mark.parametrize(
    ("query", "message"),
    [
        ({"limit": 101}, "한 번에 가져올 개수: 100 이하여야 합니다"),
        ({"page": 0}, "페이지: 1 이상이어야 합니다"),
        ({"q": "가" * 201}, "검색어: 200자까지 쓸 수 있습니다"),
        ({"status": "x"}, "상태: 쓸 수 없는 값입니다"),
    ],
)
async def test_rejects_bad_conditions(
    app: RunningApp, query: dict[str, Any], message: str
) -> None:
    response = await app.client.get(f"{API}/articles", params=query)
    assert (response.status_code, response.json()["error"]) == (422, message)


async def test_tags_are_cleaned(app: RunningApp) -> None:
    article = await app.article("태그 시험")
    response = await app.client.patch(
        f"{API}/articles/{article}", json={"tags": [" AI ", "AI", "", "RAG"]}
    )
    assert response.json()["data"]["tags"] == ["AI", "RAG"]
