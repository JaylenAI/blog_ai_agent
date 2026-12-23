import asyncio
import shutil
from collections.abc import Iterable
from pathlib import Path

from app.config import settings
from app.publishers.drawings import DiagramSource
from app.utils.logger import get_logger

logger = get_logger(__name__)


async def render_mermaid(mmd_path: Path, output_path: Path) -> bool:
    mmdc = shutil.which("mmdc")
    if not mmdc:
        logger.warning("mmdc를 찾을 수 없습니다 — Mermaid 렌더링 건너뜀")
        return False

    output_path.parent.mkdir(parents=True, exist_ok=True)
    process = await asyncio.create_subprocess_exec(
        mmdc,
        "-i", str(mmd_path),
        "-o", str(output_path),
        "-w", str(settings.diagram_width),
        "-t", settings.diagram_theme,
        "-b", settings.diagram_background,
        "--quiet",
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        _, stderr = await asyncio.wait_for(
            process.communicate(), timeout=settings.diagram_timeout
        )
    except TimeoutError:
        process.kill()
        await process.wait()
        logger.warning("Mermaid 렌더링 타임아웃: %s", mmd_path.name)
        return False

    if process.returncode != 0:
        reason = stderr.decode("utf-8", errors="replace")[:200]
        logger.warning("Mermaid 렌더링 실패 (%s): %s", mmd_path.name, reason)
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
