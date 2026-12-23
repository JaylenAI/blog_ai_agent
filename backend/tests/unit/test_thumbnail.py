from collections.abc import Callable
from pathlib import Path

import pytest

from app.config import settings
from app.images.thumbnail import DEFAULT_CATEGORY, draw_thumbnail, thumbnail_html
from app.schemas.settings import ProfileSettings
from app.utils.file_manager import THUMBNAIL_FILE, FileManager

Browser = Callable[[str], Path]
PROFILE = ProfileSettings(author="글쓴이", blog_name="블로그")
DRAW = """for a in "$@"; do
  case "$a" in --screenshot=*) printf png > "${a#--screenshot=}";; esac
done"""


@pytest.fixture
def browser(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Browser:
    """Chrome 자리에 주어진 일을 하는 스크립트를 두고, 부를 때마다 받은 인자를 적는다."""

    def install(body: str) -> Path:
        path, calls = tmp_path / "chrome.sh", tmp_path / "calls"
        path.write_text(f'#!/bin/sh\necho "$*" >> "{calls}"\n{body}\n', encoding="utf-8")
        path.chmod(0o755)
        monkeypatch.setattr(settings, "browser_path", str(path))
        return calls

    return install


async def _draw(files: FileManager, title: str = "제목") -> bool:
    return await draw_thumbnail(
        files, "a", title=title, category="", topic="주제", profile=PROFILE
    )


async def test_draws_again_only_when_the_text_changes(browser: Browser, tmp_path: Path) -> None:
    calls, files = browser(DRAW), FileManager(tmp_path)
    assert await _draw(files) and await _draw(files)
    assert len(calls.read_text().splitlines()) == 1

    assert await _draw(files, "고친 제목")
    assert len(calls.read_text().splitlines()) == 2
    assert (files.images_dir("a") / THUMBNAIL_FILE).read_bytes() == b"png"
    # 본문에 넣는 그림이 아니다.
    assert files.list_images("a") == []


@pytest.mark.parametrize("body", ["exit 1", "exit 0", "sleep 30"])
async def test_no_picture_is_reported(
    browser: Browser, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, body: str
) -> None:
    browser(body)
    monkeypatch.setattr(settings, "browser_timeout", 1)
    assert await _draw(FileManager(tmp_path)) is False


async def test_failed_drawing_is_tried_again(browser: Browser, tmp_path: Path) -> None:
    files = FileManager(tmp_path)
    browser("exit 1")
    assert await _draw(files) is False
    browser(DRAW)
    assert await _draw(files) is True


async def test_missing_browser_is_not_an_error(tmp_path: Path) -> None:
    assert await _draw(FileManager(tmp_path)) is False


async def test_sandbox_is_turned_off_only_when_asked(
    browser: Browser, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls, files = browser(DRAW), FileManager(tmp_path)
    await _draw(files, "하나")
    assert "--no-sandbox" not in calls.read_text()
    monkeypatch.setattr(settings, "browser_sandbox", False)
    await _draw(files, "둘")
    assert "--no-sandbox" in calls.read_text()


def test_text_is_escaped() -> None:
    page = thumbnail_html(
        title="<script>x</script> $title", category=DEFAULT_CATEGORY, subtitle="", profile=PROFILE
    )
    assert "<script>" not in page
    assert "&lt;script&gt;x&lt;/script&gt; $title" in page
    assert "<span>글쓴이</span><span>블로그</span>" in page
