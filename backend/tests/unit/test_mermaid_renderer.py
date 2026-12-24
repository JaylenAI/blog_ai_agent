from collections.abc import Callable
from pathlib import Path
from unittest.mock import patch

import pytest

from app.config import settings
from app.images.mermaid_renderer import render_diagrams, render_mermaid
from app.publishers.drawings import DiagramSource

Cli = Callable[[str], None]
FIND_OUTPUT = 'while [ $# -gt 0 ]; do [ "$1" = "-o" ] && out="$2"; shift; done; '
DRAW = FIND_OUTPUT + """printf '<svg id="x" viewBox="0 0 %s"></svg>' "{size}" > "$out" """
PHOTOGRAPH = """for a in "$@"; do
  case "$a" in
    --window-size=*) size="${a#*=}";;
    --screenshot=*) out="${a#*=}";;
    file://*) page="${a#file://}";;
  esac
done
{ echo "$size"; cat "$page"; } > "$out"
"""


@pytest.fixture
def cli(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Cli:
    """Mermaid CLI 자리에 주어진 일을 하는 스크립트를 둔다."""

    def install(body: str) -> None:
        path = tmp_path / "mmdc.sh"
        path.write_text(f"#!/bin/sh\n{body}\n", encoding="utf-8")
        path.chmod(0o755)
        monkeypatch.setattr(settings, "mermaid_cli_path", str(path))

    return install


@pytest.fixture
def browser(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Chrome 자리에 창 크기와 연 문서를 그대로 적는 스크립트를 둔다."""
    path = tmp_path / "chrome.sh"
    path.write_text(f"#!/bin/sh\n{PHOTOGRAPH}", encoding="utf-8")
    path.chmod(0o755)
    monkeypatch.setattr(settings, "browser_path", str(path))


@pytest.fixture
def source(tmp_path: Path) -> Path:
    path = tmp_path / "test.mmd"
    path.write_text("graph TD\n  A-->B", encoding="utf-8")
    return path


@pytest.mark.usefixtures("browser")
@pytest.mark.parametrize(
    ("natural", "window", "drawn"),
    [
        ("200 50", "1200,144", 'width="320" height="80"'),
        ("2272 568", "1200,348", 'width="1136" height="284"'),
    ],
)
async def test_every_picture_has_the_same_width(
    cli: Cli, source: Path, tmp_path: Path, natural: str, window: str, drawn: str
) -> None:
    cli(DRAW.format(size=natural))
    output = tmp_path / "output" / "test.png"
    assert await render_mermaid(source, output) is True
    picture = output.read_text(encoding="utf-8")
    assert picture.startswith(f"{window}\n")
    assert drawn in picture


@pytest.mark.usefixtures("browser")
@pytest.mark.parametrize(
    "body",
    [
        "echo 'Parse error' >&2; exit 1",
        "exit 0",
        "sleep 30",
        FIND_OUTPUT + "echo '<svg></svg>' > \"$out\"",
    ],
)
async def test_no_picture_is_reported(
    cli: Cli, source: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, body: str
) -> None:
    cli(body)
    monkeypatch.setattr(settings, "diagram_timeout", 1)
    assert await render_mermaid(source, tmp_path / "test.png") is False


async def test_missing_cli_is_not_an_error(
    source: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "mermaid_cli_path", "/no/such/mmdc")
    assert await render_mermaid(source, tmp_path / "test.png") is False


async def test_render_diagrams_draws_only_what_is_missing(tmp_path: Path) -> None:
    done, missing = DiagramSource("1", "graph TD", ""), DiagramSource("2", "graph LR", "")
    (tmp_path / f"{done.key}.png").write_bytes(b"png")

    with patch("app.images.mermaid_renderer.render_mermaid", return_value=True) as draw:
        assert await render_diagrams([done, missing], tmp_path) == 2

    draw.assert_awaited_once()
    assert (tmp_path / f"{missing.key}.mmd").read_text() == "graph LR"


async def test_render_diagrams_counts_failures_out(tmp_path: Path) -> None:
    with patch("app.images.mermaid_renderer.render_mermaid", return_value=False):
        assert await render_diagrams([DiagramSource("1", "graph", "")], tmp_path) == 0
