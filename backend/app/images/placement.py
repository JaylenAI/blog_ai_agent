"""그린 그림을 본문의 어디에 넣을지 정한다."""

import re
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from typing import Any

_FENCE = "```"
_HEADING = re.compile(r"^#{1,6}\s+(.+?)\s*$")
_LEADING_NUMBER = re.compile(r"^\d+(\.\d+)*\.?\s*")
_BREAKS_ALT = str.maketrans({"[": "(", "]": ")"})


@dataclass(frozen=True)
class _Block:
    """빈 줄로 나뉜 덩어리. 코드블록 안의 빈 줄에서는 나누지 않는다."""

    text: str
    end: int

    @property
    def heading(self) -> str:
        match = _HEADING.match(self.text.splitlines()[0])
        return match.group(1) if match else ""

    @property
    def is_only_heading(self) -> bool:
        return bool(self.heading) and "\n" not in self.text

    @property
    def is_section(self) -> bool:
        return self.text.startswith("## ")


def place_images(content: str, images: Sequence[dict[str, Any]]) -> str:
    """제목 바로 다음 덩어리 뒤에 그림을 넣는다. 맞는 제목이 없으면 마지막 절에 넣는다."""
    blocks = list(_blocks(content))
    if not blocks:
        return "\n\n".join(_reference(image) for image in images)

    placed: dict[int, list[str]] = {}
    for image in images:
        index = _find_heading(blocks, str(image.get("insert_after_heading") or ""))
        placed.setdefault(_end_after(blocks, index), []).append(_reference(image))

    for end in sorted(placed, reverse=True):
        content = "\n\n".join([content[:end], *placed[end]]) + content[end:]
    return content


def _blocks(content: str) -> Iterator[_Block]:
    start: int | None = None
    end = position = 0
    fenced = False
    for line in content.splitlines(keepends=True):
        if line.strip() or fenced:
            start = position if start is None else start
            end = position + len(line.rstrip())
            if line.startswith(_FENCE):
                fenced = not fenced
        elif start is not None:
            yield _Block(content[start:end], end)
            start = None
        position += len(line)
    if start is not None:
        yield _Block(content[start:end], end)


def _find_heading(blocks: list[_Block], wanted: str) -> int:
    """제목이 같은 덩어리, 번호만 다른 덩어리, 마지막 절 차례로 찾는다."""
    match = _HEADING.match(wanted.strip())
    wanted = match.group(1) if match else wanted.strip()
    if wanted:
        for simplify in (_plain, _without_number):
            for index, block in enumerate(blocks):
                if block.heading and simplify(block.heading) == simplify(wanted):
                    return index
    sections = [index for index, block in enumerate(blocks) if block.is_section]
    return sections[-1] if sections else len(blocks) - 1


def _end_after(blocks: list[_Block], index: int) -> int:
    """제목만 있는 덩어리면 그 아래 첫 덩어리의 끝. 곧바로 다음 제목이면 제목의 끝."""
    following = blocks[index + 1] if index + 1 < len(blocks) else None
    if blocks[index].is_only_heading and following and not following.heading:
        return following.end
    return blocks[index].end


def _plain(heading: str) -> str:
    return " ".join(heading.split()).casefold()


def _without_number(heading: str) -> str:
    return _LEADING_NUMBER.sub("", _plain(heading))


def _reference(image: dict[str, Any]) -> str:
    """그림을 부르는 마크다운. 설명에 대괄호나 줄바꿈이 있으면 문법이 깨진다."""
    alt = " ".join(str(image.get("alt") or image["filename"]).split()).translate(_BREAKS_ALT)
    return f"![{alt}](images/{image['filename']})"
