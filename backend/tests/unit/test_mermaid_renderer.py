from collections.abc import Callable
from pathlib import Path
from unittest.mock import patch

import pytest

from app.config import settings
from app.images.mermaid_renderer import render_diagrams, render_mermaid
from app.publishers.drawings import DiagramSource

Cli = Callable[[str], None]
DRAW = 'while [ $# -gt 0 ]; do [ "$1" = "-o" ] && out="$2"; shift; done; printf png > "$out"'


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
def source(tmp_path: Path) -> Path:
    path = tmp_path / "test.mmd"
    path.write_text("graph TD\n  A-->B", encoding="utf-8")
    return path


async def test_draws_into_a_new_folder(cli: Cli, source: Path, tmp_path: Path) -> None:
    cli(DRAW)
    output = tmp_path / "output" / "test.png"
    assert await render_mermaid(source, output) is True
    assert output.read_bytes() == b"png"


@pytest.mark.parametrize("body", ["echo 'Parse error' >&2; exit 1", "exit 0", "sleep 30"])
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
    done, missing = DiagramSource("1", "graph TD"), DiagramSource("2", "graph LR")
    (tmp_path / f"{done.key}.png").write_bytes(b"png")

    with patch("app.images.mermaid_renderer.render_mermaid", return_value=True) as draw:
        assert await render_diagrams([done, missing], tmp_path) == 2

    draw.assert_awaited_once()
    assert (tmp_path / f"{missing.key}.mmd").read_text() == "graph LR"


async def test_render_diagrams_counts_failures_out(tmp_path: Path) -> None:
    with patch("app.images.mermaid_renderer.render_mermaid", return_value=False):
        assert await render_diagrams([DiagramSource("1", "graph")], tmp_path) == 0
