from pathlib import Path

from app.config import settings
from app.utils.file_manager import FileManager


def _make_manager(tmp_path: Path) -> FileManager:
    return FileManager(base_dir=tmp_path)


def test_reading_does_not_create_folders(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)

    assert fm.read_text("test-slug", "final.md") is None
    assert fm.exists("test-slug", "final.md") is False
    assert fm.list_images("test-slug") == []
    assert fm.backup_content("test-slug") is None
    assert fm.has_article("test-slug") is False
    assert list(tmp_path.iterdir()) == []


def test_only_images_in_the_body_are_listed(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    for name in ("arch.svg", "arch-2.svg", "thumbnail.png"):
        (fm.make_images_dir("a") / name).write_text("x", encoding="utf-8")
    fm.write_text("a", "final.md", "![구조](images/arch-2.svg)")

    assert fm.list_images("a") == ["arch-2.svg"]


def test_make_images_dir_creates_folder(tmp_path: Path) -> None:
    path = _make_manager(tmp_path).make_images_dir("test-slug")

    assert path == tmp_path / "test-slug" / "images"
    assert path.is_dir()


def test_write_and_read_text(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("my-post", "draft.md", "# 제목\n\n본문입니다.")

    content = fm.read_text("my-post", "draft.md")
    assert content == "# 제목\n\n본문입니다."


def test_write_and_read_object(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    data = {"title": "테스트", "tags": ["AI", "ML"]}
    fm.write_json("my-post", "meta.json", data)

    loaded = fm.read_object("my-post", "meta.json")
    assert loaded == data


def test_read_rows_keeps_only_objects(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_json("my-post", "references.json", [{"url": "a"}, "깨진 줄"])

    assert fm.read_rows("my-post", "references.json") == [{"url": "a"}]
    assert fm.read_object("my-post", "references.json") == {}


def test_missing_file_reads_as_empty(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.read_text("no-slug", "no-file.md") is None
    assert fm.read_object("no-slug", "no-file.json") == {}
    assert fm.read_rows("no-slug", "no-file.json") == []


def test_exists(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("slug", "file.txt", "data")

    assert fm.exists("slug", "file.txt") is True
    assert fm.exists("slug", "nope.txt") is False


def test_delete_article_dir(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("del-slug", "final.md", "content")
    assert (tmp_path / "del-slug").exists()
    assert fm.delete_article_dir("del-slug") is True
    assert not (tmp_path / "del-slug").exists()


def test_delete_article_dir_nonexistent(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.delete_article_dir("nonexistent") is False


def test_backup_content(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("slug", "final.md", "# v1")
    version_id = fm.backup_content("slug")
    assert version_id is not None
    versions = fm.list_versions("slug")
    assert len(versions) == 1
    assert versions[0]["version_id"] == version_id


def test_only_the_newest_versions_are_kept(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    for i in range(settings.max_article_versions + 3):
        fm.replace_content("slug", f"# {i}")

    kept = [fm.get_version_content("slug", v["version_id"]) for v in fm.list_versions("slug")]
    newest = settings.max_article_versions + 1
    assert kept == [f"# {i}" for i in range(newest, newest - settings.max_article_versions, -1)]


def test_replacing_the_body_keeps_the_previous_one(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.replace_content("slug", "# v1")
    assert fm.list_versions("slug") == []

    fm.replace_content("slug", "# v2")
    fm.replace_content("slug", "# v2")
    versions = fm.list_versions("slug")
    assert [fm.get_version_content("slug", v["version_id"]) for v in versions] == ["# v1"]
    assert fm.read_text("slug", "final.md") == "# v2"
    files = [path.name for path in (tmp_path / "slug").iterdir() if path.is_file()]
    assert files == ["final.md"]


def test_backup_content_no_final(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.backup_content("empty-slug") is None


def test_get_version_content(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("slug", "final.md", "# version content")
    vid = fm.backup_content("slug")
    content = fm.get_version_content("slug", vid)
    assert content == "# version content"


def test_get_version_content_nonexistent(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.get_version_content("slug", "99999") is None


def test_restore_version(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    fm.write_text("slug", "final.md", "# v1 original")
    vid = fm.backup_content("slug")

    fm.write_text("slug", "final.md", "# v2 modified")
    assert fm.restore_version("slug", vid) is True
    restored = fm.read_text("slug", "final.md")
    assert restored == "# v1 original"


def test_restore_version_nonexistent(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.restore_version("slug", "99999") is False


def test_list_versions_empty(tmp_path: Path) -> None:
    fm = _make_manager(tmp_path)
    assert fm.list_versions("no-versions") == []


