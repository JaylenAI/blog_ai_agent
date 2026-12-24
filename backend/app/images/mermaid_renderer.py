"""다이어그램을 블로그에 올릴 PNG 로 그린다."""

import json
import re
import shutil
import tempfile
from collections.abc import Iterable
from functools import cache
from pathlib import Path
from string import Template

from app.config import settings
from app.publishers.drawings import DiagramSource
from app.utils.browser import browser_flags, find_browser, take_screenshot
from app.utils.command import run_command
from app.utils.logger import get_logger

logger = get_logger(__name__)

TEMPLATE = Path(__file__).parent / "templates" / "diagram.html"
SVG_SIZE = re.compile(r'<svg\b[^>]*\bviewBox="\S+ \S+ ([\d.]+) ([\d.]+)"')


@cache
def _template() -> Template:
    return Template(TEMPLATE.read_text(encoding="utf-8"))


async def render_mermaid(mmd_path: Path, output_path: Path) -> bool:
    mmdc = shutil.which(settings.mermaid_cli_path)
    if not mmdc:
        logger.warning("Mermaid CLI 가 없어 다이어그램을 그리지 않습니다")
        return False

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="blog-agent-") as name:
        folder = Path(name)
        svg = folder / "diagram.svg"
        if not await _draw_svg(mmdc, mmd_path, svg):
            return False
        return await _photograph(svg, output_path)


async def _draw_svg(mmdc: str, source: Path, output: Path) -> bool:
    args = [
        mmdc,
        "-i", str(source),
        "-o", str(output),
        "-t", settings.diagram_theme,
        "-b", "transparent",
        "--quiet",
        *_browser_args(output.parent),
    ]
    try:
        result = await run_command(args, timeout=settings.diagram_timeout)
    except TimeoutError:
        logger.warning("Mermaid 렌더링 시간 초과: %s", source.name)
        return False
    except OSError as e:
        logger.warning("Mermaid CLI 를 실행하지 못했습니다: %s", e)
        return False
    if result.code != 0 or not output.is_file():
        logger.warning("Mermaid 렌더링 실패 (%s): %s", source.name, result.stderr[:200])
        return False
    return True


def _browser_args(folder: Path) -> list[str]:
    """썸네일과 같은 Chrome 으로 그리게 한다. 없으면 mmdc 가 스스로 찾는다."""
    browser = find_browser()
    if browser is None:
        return []
    config = folder / "puppeteer.json"
    config.write_text(json.dumps({"executablePath": browser, "args": browser_flags()}))
    return ["-p", str(config)]


async def _photograph(svg: Path, output: Path) -> bool:
    """발행 화면이 그릴 때(rasterize.ts)와 같은 폭 · 배율로 찍는다."""
    size = SVG_SIZE.search(svg.read_text(encoding="utf-8"))
    if size is None:
        logger.warning("%s 의 크기를 알 수 없습니다", output.name)
        return False

    natural_width, natural_height = float(size[1]), float(size[2])
    canvas, padding = settings.diagram_width, settings.diagram_padding
    scale = min((canvas - padding * 2) / natural_width, settings.diagram_max_scale)
    height = round(natural_height * scale)
    page = svg.with_suffix(".html")
    page.write_text(
        _template().substitute(
            source=svg.name,
            width=round(natural_width * scale),
            height=height,
            padding=padding,
            background=settings.diagram_background,
        ),
        encoding="utf-8",
    )
    return await take_screenshot(page, output, width=canvas, height=height + padding * 2)


async def render_diagrams(diagrams: Iterable[DiagramSource], out_dir: Path) -> int:
    """아직 그리지 않은 다이어그램을 그리고, 그림이 준비된 개수를 돌려준다."""
    ready = 0
    for diagram in diagrams:
        png = out_dir / f"{diagram.key}.png"
        if not png.is_file():
            source = png.with_suffix(".mmd")
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_text(diagram.code, encoding="utf-8")
            if not await render_mermaid(source, png):
                continue
        ready += 1
    return ready
