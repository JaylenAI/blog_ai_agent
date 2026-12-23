import base64
from pathlib import Path

import pytest
from httpx import AsyncClient

from app.config import settings
from app.dependencies import get_file_manager
from app.publishers.drawings import drawing_key
from app.utils.file_manager import FileManager

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
DIAGRAM = "graph TD\n  A-->B"
SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'
MARKDOWN = f"""# 제목

| 가 | 나 |
|---|---|
| 1 | 2 |

```mermaid
{DIAGRAM}
```

![구조](images/arch.svg)
"""


@pytest.fixture
async def article(client: AsyncClient, tmp_path: Path) -> tuple[str, str, FileManager]:
    """본문 · 그림 · 메타가 갖춰진 글. (API 주소, slug, 파일 관리자)"""
    fm = FileManager(tmp_path)
    client._transport.app.dependency_overrides[get_file_manager] = lambda: fm
    data = (await client.post("/api/v1/articles", json={"topic": "발행 시험"})).json()["data"]
    slug = data["slug"]
    fm.write_text(slug, "final.md", MARKDOWN)
    fm.write_json(slug, "meta.json", {"seo_keywords": ["AI", "RAG"], "category": "기술"})
    (fm.make_images_dir(slug) / "arch.svg").write_text(SVG)
    return f"/api/v1/articles/{data['id']}", slug, fm


async def _html(client: AsyncClient, url: str, images: str = "embed") -> str:
    response = await client.get(f"{url}/html", params={"images": images})
    assert response.status_code == 200
    return response.json()["data"]


async def test_kit_is_built_from_the_current_content(client: AsyncClient, article: tuple) -> None:
    url, _, _ = article
    kit = (await client.get(f"{url}/publish-kit")).json()["data"]

    assert kit["tags"] == ["AI", "RAG"]
    assert kit["category"] == "기술"
    assert kit["diagrams"] == [
        {
            "name": "다이어그램 1",
            "content": DIAGRAM,
            "drawing_key": drawing_key(DIAGRAM),
            "drawing_url": None,
        }
    ]
    assert kit["images"][0]["drawing_key"] == drawing_key(SVG)
    assert kit["drawing_style"]["background"] == settings.diagram_background


async def test_edits_reach_the_kit_and_the_html(client: AsyncClient, article: tuple) -> None:
    url, slug, fm = article
    await client.patch(url, json={"tags": ["캐시", "Redis"], "title": "새 제목", "category": "DB"})

    kit = (await client.get(f"{url}/publish-kit")).json()["data"]
    assert kit["tags"] == ["캐시", "Redis"]
    assert '<meta name="keywords" content="캐시, Redis">' in await _html(client, url)
    meta = {"seo_keywords": ["캐시", "Redis"], "title": "새 제목", "category": "DB"}
    assert fm.read_object(slug, "meta.json") == meta


async def test_kit_without_content(client: AsyncClient, tmp_path: Path) -> None:
    client._transport.app.dependency_overrides[get_file_manager] = lambda: FileManager(tmp_path)
    article_id = (await client.post("/api/v1/articles", json={"topic": "빈 글"})).json()["data"][
        "id"
    ]
    kit = (await client.get(f"/api/v1/articles/{article_id}/publish-kit")).json()["data"]

    assert kit["markdown"] is None
    assert kit["tags"] == []
    assert kit["word_count"] == 0
    assert (await client.get(f"/api/v1/articles/{article_id}/html")).status_code == 404


async def test_edit_and_restore_reach_the_publish_html(client: AsyncClient, article: tuple) -> None:
    url, slug, fm = article
    fm.write_text(slug, "tistory.html", "옛 HTML")

    await client.put(f"{url}/content", json={"content": "# 고친 제목"})
    assert "<h1>고친 제목</h1>" in await _html(client, url)
    assert "<h1>고친 제목</h1>" in (fm.read_text(slug, "tistory.html") or "")

    version = (await client.get(f"{url}/versions")).json()["data"][0]["version_id"]
    restored = await client.post(f"{url}/versions/{version}/restore")
    assert restored.json()["data"]["word_count"] > 0
    assert "<table" in await _html(client, url)
    assert "<table" in (fm.read_text(slug, "tistory.html") or "")


async def test_drawings_replace_code_and_svg(client: AsyncClient, article: tuple) -> None:
    url, _, _ = article
    before = await _html(client, url)
    assert "graph TD" in before
    assert "data:image/svg+xml;base64," in before

    for source in (DIAGRAM, SVG):
        saved = await client.put(f"{url}/drawings/{drawing_key(source)}", content=PNG)
        assert saved.status_code == 200
        assert (await client.get(saved.json()["data"]["url"])).content == PNG

    after = await _html(client, url)
    assert after.count(f"data:image/png;base64,{base64.b64encode(PNG).decode()}") == 2
    assert "graph TD" not in after
    assert "svg+xml" not in after


async def test_changed_diagram_does_not_use_the_old_drawing(
    client: AsyncClient, article: tuple
) -> None:
    url, _, _ = article
    await client.put(f"{url}/drawings/{drawing_key(DIAGRAM)}", content=PNG)
    changed = MARKDOWN.replace("A-->B", "A-->C")
    await client.put(f"{url}/content", json={"content": changed})

    assert "A--&gt;C" in await _html(client, url)


async def test_placeholder_mode_marks_where_images_go(client: AsyncClient, article: tuple) -> None:
    url, _, _ = article
    html = await _html(client, url, "placeholder")

    assert "[그림 자리] arch.svg — 구조" in html
    assert "data:image" not in html


async def test_drawing_upload_is_checked(
    client: AsyncClient, article: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    url, _, _ = article
    own = f"{url}/drawings/{drawing_key(DIAGRAM)}"

    assert (await client.put(own, content=b"<svg>")).status_code == 400
    assert (await client.put(f"{url}/drawings/0123456789abcdef", content=PNG)).status_code == 404
    assert (await client.get(own)).status_code == 404
    monkeypatch.setattr(settings, "drawing_max_bytes", 8)
    assert (await client.put(own, content=PNG)).status_code == 413


async def test_unknown_article(client: AsyncClient) -> None:
    for path in ("publish-kit", "html", "references"):
        assert (await client.get(f"/api/v1/articles/9999/{path}")).status_code == 404
