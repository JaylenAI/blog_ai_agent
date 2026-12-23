import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.claude.client import ClaudeResponse
from app.images.image_generator import ImageGenerator
from app.images.svg_sanitizer import InvalidSvgError, extract_svg
from app.utils.drafts import Drafts
from app.utils.file_manager import FileManager

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">{}</svg>'


def _generator(tmp_path, *, plan: list[dict], svg: str) -> tuple[ImageGenerator, FileManager]:
    claude = MagicMock()
    claude.run_json = AsyncMock(return_value={"images": plan})
    claude.run = AsyncMock(return_value=ClaudeResponse(text=svg))
    files = FileManager(tmp_path)
    return ImageGenerator(claude, files), files


def _names(files: FileManager) -> list[str]:
    return sorted(path.name for path in files.images_dir("a").glob("*"))


async def test_server_chooses_the_path(tmp_path) -> None:
    plan = [{"filename": "../../PWNED.svg"}, {"filename": "pwned.png"}, {"filename": "그림"}]
    generator, files = _generator(tmp_path, plan=plan, svg=SVG.format("<rect/>"))
    drafts = Drafts(files, "a")
    await generator.generate_all("a", "본문", "주제", drafts=drafts, max_images=3)
    assert _names(files) == ["figure.svg", "pwned-2.svg", "pwned.svg"]
    assert [path.name for path in tmp_path.iterdir()] == ["a"]


async def test_plan_is_limited(tmp_path) -> None:
    plan = [{"filename": f"{n}.svg"} for n in range(5)]
    generator, files = _generator(tmp_path, plan=plan, svg=SVG.format("<rect/>"))
    drafts = Drafts(files, "a")
    assert len(await generator.plan_images("a", "본문", "주제", drafts=drafts, max_images=2)) == 2


async def test_broken_svg_is_reported_not_saved(tmp_path) -> None:
    generator, files = _generator(tmp_path, plan=[{"filename": "a.svg"}], svg="<svg><rect></svg>")
    drafts = Drafts(files, "a")
    results = await generator.generate_all("a", "본문", "주제", drafts=drafts, max_images=1)
    assert results[0]["success"] is False
    assert _names(files) == []
    assert json.loads(files.read_text("a", "image_results.json") or "")[0]["error"]


async def test_resumed_run_draws_only_what_is_missing(tmp_path) -> None:
    generator, files = _generator(tmp_path, plan=[{"filename": "a.svg"}], svg="그림이 없습니다")
    drafts = Drafts(files, "a")
    await generator.generate_all("a", "본문", "주제", drafts=drafts, max_images=1)
    generator._claude.run.return_value = ClaudeResponse(text=SVG.format("<rect/>"))
    for _ in range(2):
        results = await generator.generate_all("a", "본문", "주제", drafts=drafts, max_images=1)
    assert results[0]["success"] is True
    assert generator._claude.run_json.await_count == 1
    assert generator._claude.run.await_count == 2


@pytest.mark.parametrize(
    "unsafe",
    [
        "<script>x()</script>",
        '<rect onclick="x()"/>',
        "<rect onload='x()'/>",
        '<a href="javascript:x()"><rect/></a>',
        '<use href="http://a.com/x.svg#a"/>',
        "<foreignObject><iframe/></foreignObject>",
        "<style>@import url(http://a.com);</style>",
        '<rect style="fill:url(http://a.com)"/>',
        '<animate attributeName="href" to="javascript:x()"/>',
        '<image href="http://a.com/a.png"/>',
    ],
)
def test_unsafe_parts_are_removed(unsafe: str) -> None:
    cleaned = extract_svg(SVG.format(f"<rect/>{unsafe}"))
    for word in ("script", "onclick", "onload", "a.com", "iframe", "animate", "<image"):
        assert word not in cleaned


def test_drawing_parts_are_kept() -> None:
    body = (
        '<defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs>'
        '<rect fill="url(#g)"/><text>A &amp; B&nbsp;R&D &rarr;</text>'
    )
    cleaned = extract_svg(f"설명\n```svg\n{SVG.format(body)}\n```")
    assert 'fill="url(#g)"' in cleaned
    assert "A &amp; B\xa0R&amp;D →" in cleaned


@pytest.mark.parametrize("text", ["그림이 없습니다", "<svg><g/></svg>", "<svg><rect></svg>"])
def test_unusable_answer_is_refused(text: str) -> None:
    with pytest.raises(InvalidSvgError):
        extract_svg(text)
