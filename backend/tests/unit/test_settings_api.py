import json
import logging
from collections.abc import Iterator
from pathlib import Path
from unittest.mock import patch

import pytest
from httpx import AsyncClient

from app.config import settings
from app.dependencies import get_file_manager
from app.services.legacy_files import adopt_legacy_settings
from app.services.user_settings import SETTINGS_FILE, UserSettings
from app.utils.file_manager import FileManager

GENERAL = {
    "stage_timeout": 900,
    "image_generation_enabled": False,
    "max_images_per_article": 2,
    "max_rewrites": 1,
    "log_level": "WARNING",
}


@pytest.fixture(autouse=True)
def keep_log_level() -> Iterator[None]:
    before = logging.getLogger().level
    yield
    logging.getLogger().setLevel(before)


def _write(data_dir: Path, data: object) -> None:
    data_dir.mkdir(parents=True, exist_ok=True)
    text = data if isinstance(data, str) else json.dumps(data)
    (data_dir / SETTINGS_FILE).write_text(text, encoding="utf-8")


# --- style-guide ---


async def test_get_style_guide_exists(client: AsyncClient) -> None:
    fake_content = "# Blog Style Guide\n\nrules here"
    with patch("app.api.v1.settings.STYLE_GUIDE_PATH") as mock_path:
        mock_path.exists.return_value = True
        mock_path.read_text.return_value = fake_content
        response = await client.get("/api/v1/settings/style-guide")

    assert response.status_code == 200
    assert response.text == fake_content


async def test_get_style_guide_not_found(client: AsyncClient) -> None:
    with patch("app.api.v1.settings.STYLE_GUIDE_PATH") as mock_path:
        mock_path.exists.return_value = False
        response = await client.get("/api/v1/settings/style-guide")

    assert response.status_code == 200
    assert "찾을 수 없습니다" in response.text


# --- 저장과 읽기 ---


@pytest.mark.parametrize(
    ("name", "value"),
    [
        (
            "profile",
            {
                "author": "글쓴이",
                "blog_name": "내 블로그",
                "blog_url": "https://my.tistory.com",
                "avatar_initials": "MB",
            },
        ),
        (
            "obsidian",
            {"vault_path": "/my/vault", "frontmatter_tags": ["blog/draft"], "auto_save": False},
        ),
        ("general", GENERAL),
    ],
)
async def test_saved_settings_are_read_back(client: AsyncClient, name: str, value: dict) -> None:
    saved = await client.put(f"/api/v1/settings/{name}", json=value)
    assert saved.status_code == 200
    assert saved.json()["data"] == value

    response = await client.get(f"/api/v1/settings/{name}")
    assert response.json()["data"] == value


async def test_saving_one_section_keeps_the_others(client: AsyncClient) -> None:
    await client.put("/api/v1/settings/obsidian", json={"vault_path": "/my/vault"})
    await client.put("/api/v1/settings/general", json=GENERAL)
    assert UserSettings().obsidian.vault_path == "/my/vault"


async def test_defaults_come_from_the_environment(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "blog_author", "환경 글쓴이")
    monkeypatch.setattr(settings, "obsidian_vault_path", "/env/vault")
    monkeypatch.setattr(settings, "stage_timeout", 700)
    profile = (await client.get("/api/v1/settings/profile")).json()["data"]
    obsidian = (await client.get("/api/v1/settings/obsidian")).json()["data"]
    general = (await client.get("/api/v1/settings/general")).json()["data"]
    assert profile["author"] == "환경 글쓴이"
    assert obsidian == {
        "vault_path": "/env/vault",
        "frontmatter_tags": ["blog/published"],
        "auto_save": True,
    }
    assert general["stage_timeout"] == 700


async def test_blog_url_without_scheme_gets_https(client: AsyncClient) -> None:
    body = {"author": "글쓴이", "blog_name": "블로그", "blog_url": " my.tistory.com/ "}
    response = await client.put("/api/v1/settings/profile", json=body)
    assert response.json()["data"]["blog_url"] == "https://my.tistory.com"


async def test_log_level_applies_at_once(client: AsyncClient) -> None:
    await client.put("/api/v1/settings/general", json=GENERAL)
    assert logging.getLogger().level == logging.WARNING


async def test_out_of_range_value_is_refused_with_a_reason(client: AsyncClient) -> None:
    body = {**GENERAL, "max_images_per_article": 99, "log_level": "LOUD"}
    response = await client.put("/api/v1/settings/general", json=body)
    assert response.status_code == 422
    assert response.json() == {
        "success": False,
        "data": None,
        "error": "글당 최대 이미지 수: 10 이하여야 합니다 · 로그 레벨: 쓸 수 없는 값입니다",
        "meta": None,
    }


# --- 저장 파일이 온전하지 않을 때 ---


async def test_only_the_bad_value_falls_back(isolated_data_dir: Path) -> None:
    _write(isolated_data_dir, {"general": {**GENERAL, "stage_timeout": 5}})
    general = UserSettings().general
    assert general.stage_timeout == settings.stage_timeout
    assert general.max_images_per_article == 2


async def test_broken_file_is_reported_and_kept(
    client: AsyncClient, isolated_data_dir: Path
) -> None:
    _write(isolated_data_dir, '{"general": ')
    read = await client.get("/api/v1/settings/general")
    assert read.status_code == 400
    assert "설정 파일을 읽지 못했습니다" in read.json()["error"]

    write = await client.put("/api/v1/settings/general", json=GENERAL)
    assert write.status_code == 400
    assert (isolated_data_dir / SETTINGS_FILE).read_text(encoding="utf-8") == '{"general": '


# --- 0.1 이 남긴 파일 ---


def test_blog_url_moves_from_general_to_profile(isolated_data_dir: Path) -> None:
    _write(
        isolated_data_dir,
        {"general": {**GENERAL, "tistory_blog_url": "https://old.tistory.com"}},
    )
    assert UserSettings().profile.blog_url == "https://old.tistory.com"
    assert UserSettings().general.max_images_per_article == 2


def test_legacy_file_is_copied_once(tmp_path: Path, isolated_data_dir: Path) -> None:
    legacy = tmp_path / "legacy"
    _write(legacy, {"obsidian": {"vault_path": "/old/vault"}})
    adopt_legacy_settings(legacy)
    assert UserSettings().obsidian.vault_path == "/old/vault"
    assert (legacy / SETTINGS_FILE).exists()

    _write(legacy, {"obsidian": {"vault_path": "/changed"}})
    adopt_legacy_settings(legacy)
    assert UserSettings().obsidian.vault_path == "/old/vault"


# --- 일괄 편집 ---


@pytest.fixture
def files(client: AsyncClient, tmp_path: Path) -> FileManager:
    manager = FileManager(tmp_path / "articles")
    client._transport.app.dependency_overrides[get_file_manager] = lambda: manager
    return manager


async def _create(client: AsyncClient, topic: str) -> dict:
    return (await client.post("/api/v1/articles", json={"topic": topic})).json()["data"]


async def test_batch_update_changes_the_articles_and_the_publish_tags(
    client: AsyncClient, files: FileManager
) -> None:
    articles = [await _create(client, topic) for topic in ("첫 글", "둘째 글")]
    files.write_json(articles[0]["slug"], "meta.json", {"title": "제목", "seo_keywords": ["old"]})

    response = await client.post(
        "/api/v1/settings/batch-update",
        json={
            "article_ids": [articles[0]["id"], articles[1]["id"], 9999],
            "category": "AI/ML",
            "tags": ["python", "ai"],
            "status": "ready",
        },
    )
    assert response.json()["data"] == {
        "updated": 2,
        "not_found": [9999],
        "being_written": [],
    }

    for article in articles:
        saved = (await client.get(f"/api/v1/articles/{article['id']}")).json()["data"]
        assert saved["category"] == "AI/ML"
        assert saved["status"] == "ready"
        assert saved["tags"] == ["python", "ai"]
    meta = files.read_json(articles[0]["slug"], "meta.json")
    assert meta == {"title": "제목", "seo_keywords": ["python", "ai"]}
    assert files.read_json(articles[1]["slug"], "meta.json") is None


async def test_batch_update_keeps_fields_that_were_not_sent(
    client: AsyncClient, files: FileManager
) -> None:
    article = await _create(client, "그대로 둘 글")
    await client.patch(f"/api/v1/articles/{article['id']}", json={"tags": ["keep"]})
    await client.post(
        "/api/v1/settings/batch-update",
        json={"article_ids": [article["id"]], "category": "DevOps"},
    )
    saved = (await client.get(f"/api/v1/articles/{article['id']}")).json()["data"]
    assert (saved["category"], saved["tags"], saved["status"]) == ("DevOps", ["keep"], "draft")


async def test_batch_update_refuses_an_unknown_status(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/settings/batch-update", json={"article_ids": [1], "status": "nope"}
    )
    assert response.status_code == 422
    assert response.json()["error"] == "상태: 쓸 수 없는 값입니다"
