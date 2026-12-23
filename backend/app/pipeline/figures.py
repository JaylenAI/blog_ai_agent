"""고친 섹션의 그림을 고친 글에 맞춘다. 이미 맞는 그림은 그대로 둔다."""

from __future__ import annotations

import asyncio
import re
from collections.abc import Collection
from dataclasses import dataclass, field

from app.claude.client import ClaudeClient
from app.claude.prompts.image_generator import FIGURE_FITS, FigureUpdatePrompt
from app.config import settings
from app.images.svg_sanitizer import InvalidSvgError, extract_svg
from app.utils.drafts import Drafts
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger
from app.utils.markdown import image_paths, split_sections

logger = get_logger(__name__)

FOLDER = "images/"
_SERIAL = re.compile(r"-\d+$")


@dataclass(frozen=True)
class FigureUpdate:
    """sections 와 failed 는 그림을 바꾼 섹션, 바꾸지 못한 섹션의 순서(0부터)다."""

    content: str
    count: int = 0
    sections: list[int] = field(default_factory=list)
    failed: list[int] = field(default_factory=list)


class FigureUpdater:
    def __init__(self, claude: ClaudeClient, file_manager: FileManager) -> None:
        self._claude = claude
        self._fm = file_manager
        self._prompt = FigureUpdatePrompt()

    def count(self, slug: str, content: str, sections: Collection[int]) -> int:
        """살펴볼 그림의 수."""
        return len(self._find(slug, split_sections(content), sections))

    async def update(
        self, slug: str, content: str, sections: Collection[int], request: str, *, drafts: Drafts
    ) -> FigureUpdate:
        """어긋난 그림을 다시 그린다. 앞 버전의 본문이 보여 줄 그림은 남겨 둔다."""
        parts = split_sections(content)
        found = self._find(slug, parts, sections)
        answers = await asyncio.gather(
            *(self._redraw(slug, name, parts[index], request, drafts) for index, name in found)
        )
        count = 0
        changed: set[int] = set()
        failed: set[int] = set()
        for (index, name), answer in zip(found, answers, strict=True):
            if isinstance(answer, Exception):
                logger.warning("그림을 다시 그리지 못함 (%s): %s", name, answer)
                failed.add(index)
            elif answer:
                redrawn = self._save_next(slug, name, answer)
                parts[index] = parts[index].replace(f"]({FOLDER}{name}", f"]({FOLDER}{redrawn}")
                changed.add(index)
                count += 1
        return FigureUpdate(
            "\n\n".join(parts) if changed else content, count, sorted(changed), sorted(failed)
        )

    def _find(
        self, slug: str, parts: list[str], sections: Collection[int]
    ) -> list[tuple[int, str]]:
        """(섹션의 순서, 파일 이름). 사람이 넣은 사진이나 바깥 그림은 다시 그릴 수 없어 뺀다."""
        return [
            (index, name)
            for index in sorted(sections)
            if index < len(parts)
            for path in dict.fromkeys(image_paths(parts[index]))
            if path.startswith(FOLDER) and path.endswith(".svg")
            if self._fm.image_path(slug, name := path.removeprefix(FOLDER))
        ]

    async def _redraw(
        self, slug: str, name: str, section: str, request: str, drafts: Drafts
    ) -> str | InvalidSvgError | RuntimeError:
        """다시 그린 SVG. 지금 그림이 맞으면 빈 글자."""
        file = self._fm.image_path(slug, name)
        assert file is not None
        svg = file.read_text(encoding="utf-8")
        prompt = self._prompt.render(svg=svg, section=section, request=request)
        if (saved := drafts.find(prompt)) is not None:
            return saved
        try:
            response = await self._claude.run(prompt, timeout=settings.image_generation_timeout)
            fits = response.text.strip().strip("`.") == FIGURE_FITS
            answer = "" if fits else extract_svg(response.text)
        except (RuntimeError, InvalidSvgError) as e:
            return e
        if answer == svg:
            answer = ""
        drafts.keep(prompt, answer)
        return answer

    def _save_next(self, slug: str, name: str, svg: str) -> str:
        """arch.svg 다음은 arch-2.svg. 브라우저가 간직한 앞 그림과도 섞이지 않는다."""
        stem = _SERIAL.sub("", name.removesuffix(".svg"))
        number = 2
        while self._fm.image_path(slug, f"{stem}-{number}.svg"):
            number += 1
        redrawn = f"{stem}-{number}.svg"
        (self._fm.make_images_dir(slug) / redrawn).write_text(svg, encoding="utf-8")
        return redrawn
