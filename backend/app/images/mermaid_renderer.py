import shutil
from collections.abc import Iterable
from pathlib import Path

from app.config import settings
from app.publishers.drawings import DiagramSource
from app.utils.command import run_command
from app.utils.logger import get_logger

logger = get_logger(__name__)


async def render_mermaid(mmd_path: Path, output_path: Path) -> bool:
    mmdc = shutil.which(settings.mermaid_cli_path)
    if not mmdc:
        logger.warning("Mermaid CLI 가 없어 다이어그램을 그리지 않습니다")
        return False

    output_path.parent.mkdir(parents=True, exist_ok=True)
    args = [
        mmdc,
        "-i", str(mmd_path),
        "-o", str(output_path),
        "-w", str(settings.diagram_width),
        "-t", settings.diagram_theme,
        "-b", settings.diagram_background,
        "--quiet",
    ]
    try:
        result = await run_command(args, timeout=settings.diagram_timeout)
    except TimeoutError:
        logger.warning("Mermaid 렌더링 시간 초과: %s", mmd_path.name)
        return False
    except OSError as e:
        logger.warning("Mermaid CLI 를 실행하지 못했습니다: %s", e)
        return False
    if result.code != 0:
        logger.warning("Mermaid 렌더링 실패 (%s): %s", mmd_path.name, result.stderr[:200])
        return False
    return output_path.is_file()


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
