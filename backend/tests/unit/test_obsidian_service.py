from pathlib import Path

import pytest

from app.exceptions import InvalidStateError
from app.schemas.settings import ObsidianSettings
from app.services.obsidian_service import ObsidianService, format_obsidian_note
from app.utils.file_manager import FileManager


@pytest.fixture
def vault(tmp_path: Path) -> Path:
    path = tmp_path / "vault"
    path.mkdir()
    return path


@pytest.fixture
def files(tmp_path: Path) -> FileManager:
    return FileManager(tmp_path / "articles")


def _write(files: FileManager, slug: str, title: str = "같은 제목", body: str = "# 본문") -> None:
    files.write_text(slug, "final.md", body)
    files.write_json(slug, "meta.json", {"title": title, "category": "AI"})


def _service(files: FileManager, vault: Path) -> ObsidianService:
    return ObsidianService(files, ObsidianSettings(vault_path=str(vault)))


def test_missing_vault_is_explained(files: FileManager) -> None:
    _write(files, "a")
    with pytest.raises(InvalidStateError, match="/nonexistent"):
        _service(files, Path("/nonexistent")).save_article("a")


def test_article_without_content_is_refused(files: FileManager, vault: Path) -> None:
    with pytest.raises(InvalidStateError):
        _service(files, vault).save_article("a")


def test_same_title_makes_two_notes(files: FileManager, vault: Path) -> None:
    for slug in ("a", "b"):
        _write(files, slug, body=slug)
    names = [_service(files, vault).save_article(slug).name for slug in ("a", "b")]
    assert names == ["같은 제목.md", "같은 제목 (2).md"]


def test_saving_again_updates_own_note(files: FileManager, vault: Path) -> None:
    _write(files, "a")
    first = _service(files, vault).save_article("a")
    files.write_text("a", "final.md", "# 고친 본문")
    assert _service(files, vault).save_article("a") == first
    assert "고친 본문" in first.read_text(encoding="utf-8")


def test_note_edited_by_user_is_kept(files: FileManager, vault: Path) -> None:
    _write(files, "a")
    first = _service(files, vault).save_article("a")
    first.write_text("사용자가 고친 노트", encoding="utf-8")
    assert _service(files, vault).save_article("a") != first
    assert first.read_text(encoding="utf-8") == "사용자가 고친 노트"


def test_images_are_copied_and_relinked(files: FileManager, vault: Path) -> None:
    _write(files, "a", body="![구조](images/arch.svg) ![없음](images/none.png)")
    (files.make_images_dir("a") / "arch.svg").write_text("<svg/>", encoding="utf-8")
    note = _service(files, vault).save_article("a").read_text(encoding="utf-8")
    assert (vault / "attachments/같은 제목/arch.svg").is_file()
    assert "![구조](attachments/같은%20제목/arch.svg)" in note
    assert "![없음](images/none.png)" in note


def test_frontmatter_survives_quotes_and_spaces() -> None:
    note = format_obsidian_note(
        "본문", {"title": '"따옴표"', "seo_keywords": ["AI Agent"]}, ["blog/published"]
    )
    assert 'title: "\\"따옴표\\""' in note
    assert "keyword/AI-Agent" in note
    assert "category/uncategorized" in note
