from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.images.mermaid_renderer import render_diagrams, render_mermaid
from app.publishers.drawings import DiagramSource


@pytest.mark.asyncio
async def test_render_mermaid_success(tmp_path: Path) -> None:
    mmd_path = tmp_path / "test.mmd"
    mmd_path.write_text("graph TD\n  A-->B")
    output_path = tmp_path / "output" / "test.png"
    output_path.parent.mkdir()
    output_path.write_bytes(b"png")

    mock_proc = AsyncMock()
    mock_proc.communicate.return_value = (b"", b"")
    mock_proc.returncode = 0

    with (
        patch("app.images.mermaid_renderer.shutil.which", return_value="/usr/bin/mmdc"),
        patch("asyncio.create_subprocess_exec", return_value=mock_proc),
    ):
        result = await render_mermaid(mmd_path, output_path)

    assert result is True


@pytest.mark.asyncio
async def test_render_mermaid_failure(tmp_path: Path) -> None:
    mmd_path = tmp_path / "test.mmd"
    mmd_path.write_text("invalid mermaid")
    output_path = tmp_path / "test.png"

    mock_proc = AsyncMock()
    mock_proc.communicate.return_value = (b"", b"Parse error")
    mock_proc.returncode = 1

    with (
        patch("app.images.mermaid_renderer.shutil.which", return_value="/usr/bin/mmdc"),
        patch("asyncio.create_subprocess_exec", return_value=mock_proc),
    ):
        result = await render_mermaid(mmd_path, output_path)

    assert result is False


@pytest.mark.asyncio
async def test_render_mermaid_no_mmdc(tmp_path: Path) -> None:
    mmd_path = tmp_path / "test.mmd"
    mmd_path.write_text("graph TD\n  A-->B")
    output_path = tmp_path / "test.png"

    with patch("shutil.which", return_value=None):
        result = await render_mermaid(mmd_path, output_path)

    assert result is False


@pytest.mark.asyncio
async def test_render_mermaid_timeout(tmp_path: Path) -> None:
    mmd_path = tmp_path / "test.mmd"
    mmd_path.write_text("graph TD\n  A-->B")
    output_path = tmp_path / "test.png"

    mock_proc = AsyncMock()
    mock_proc.kill = MagicMock()
    mock_proc.communicate.side_effect = TimeoutError()

    with (
        patch("app.images.mermaid_renderer.shutil.which", return_value="/usr/bin/mmdc"),
        patch("asyncio.create_subprocess_exec", return_value=mock_proc),
    ):
        result = await render_mermaid(mmd_path, output_path)

    assert result is False
    mock_proc.kill.assert_called_once()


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
