from __future__ import annotations

import re

# 본문 전체를 감싼 코드펜스를 탐지한다. LLM이 마크다운 결과물을
# ```markdown ... ``` 또는 ``` ... ``` 으로 한 번 더 감싸는 실수를 교정한다.
_WRAPPING_FENCE = re.compile(
    r"^\s*```[ \t]*([A-Za-z0-9_-]*)[ \t]*\r?\n(.*?)\r?\n```[ \t]*\s*$",
    re.DOTALL,
)

# 코드펜스로 인정하지 않을 언어 토큰 — 이 경우는 진짜 코드블록일 수 있으므로 벗기지 않는다.
_FENCE_LANGS_TO_STRIP = {"", "markdown", "md", "mdx"}


def strip_wrapping_code_fence(text: str) -> str:
    """본문 전체를 감싼 불필요한 코드펜스를 제거한다.

    LLM이 글 전체를 ```markdown ... ``` 으로 감싸 반환하면 렌더러가
    글 전체를 하나의 코드블록으로 표시한다. 바깥 펜스가 본문을 통째로
    감싸고 있을 때만 제거하며, 본문 중간의 정상 코드블록(```bash 등)은
    건드리지 않는다.
    """
    if "```" not in text:
        return text

    match = _WRAPPING_FENCE.match(text.strip())
    if match is None:
        return text

    lang = match.group(1).lower()
    if lang not in _FENCE_LANGS_TO_STRIP:
        return text

    inner = match.group(2)
    # 벗겨낸 안쪽이 또 다른 단일 래핑 펜스라면 한 번 더 처리한다(이중 래핑 방지).
    return strip_wrapping_code_fence(inner)


_CODE = re.compile(r"```[\s\S]*?```")
_FENCED_BLOCK = re.compile(r"^```.*?^```[ \t]*$", re.DOTALL | re.MULTILINE)
_BLOCK_OR_NOTE = re.compile(
    rf"({_FENCED_BLOCK.pattern})|^[ \t]*<!--.*?-->[ \t]*(?:\n|\Z)", re.DOTALL | re.MULTILINE
)
_SECTION_START = re.compile(r"^## ", re.MULTILINE)
_IMAGE_PATH = re.compile(r"!\[[^\]]*\]\(([^)\s]+)[^)]*\)")
_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
_TAG = re.compile(r"</?[a-zA-Z][^>]*>")
# "2. ", "2-1. ", "2.1 " 처럼 제목 앞에 붙는 번호
_LEADING_NUMBER = re.compile(r"^\d+(?:[.-]\d+)*\.?\s*")
_LINE_BREAKS = re.compile(r"\s*\n\s*")


def written_text(answer: str) -> str:
    """모델의 답에서 본문만 남긴다.

    답 전체를 감싼 코드펜스와 「TODO: 측정값 기재」 같은 주석 줄을 걷어낸다. 주석은 화면에
    보이지 않아 검수에서도 놓친다. 코드블록 안의 주석은 독자가 볼 코드이므로 남긴다.
    """
    text = strip_wrapping_code_fence(answer.strip())
    return _BLOCK_OR_NOTE.sub(lambda match: match.group(1) or "", text).strip()


def without_code(content: str) -> str:
    return _CODE.sub("", content)


def reading_length(content: str) -> int:
    """독자가 읽는 글자 수(공백 포함). 화면, DB, 검증이 말하는 분량은 모두 이 값이다.

    코드와 그림, 링크 주소, 표 태그는 세지 않는다. 세면 표와 코드가 많은 글이
    읽을 글은 알맞은데도 길다고 나온다.
    """
    text = _IMAGE_PATH.sub("", _FENCED_BLOCK.sub("", content))
    text = _TAG.sub("", _LINK.sub(r"\1", text))
    return len(_LINE_BREAKS.sub("\n", text).strip())


def split_sections(content: str) -> list[str]:
    """본문을 H2 단위로 나눈다. 첫 H2 앞의 글은 버리지 않고 첫 섹션에 붙인다.

    코드블록 안에서 ## 로 시작하는 주석은 제목이 아니다.
    """
    fenced = [match.span() for match in _FENCED_BLOCK.finditer(content)]
    starts = [
        match.start()
        for match in _SECTION_START.finditer(content)
        if not any(begin < match.start() < end for begin, end in fenced)
    ]
    if not starts:
        return []
    bounds = [0, *starts[1:], len(content)]
    return [content[begin:end].strip() for begin, end in zip(bounds, bounds[1:], strict=False)]


def split_lead(section: str) -> tuple[str, str]:
    """H2 제목 줄 앞의 글과 나머지."""
    match = _SECTION_START.search(section)
    start = match.start() if match else 0
    return section[:start], section[start:]


def section_heading(section: str) -> str:
    """섹션의 H2 제목 줄."""
    match = _SECTION_START.search(section)
    return section[match.start() :].splitlines()[0].strip() if match else ""


def without_number(heading: str) -> str:
    """번호를 뗀 제목."""
    return _LEADING_NUMBER.sub("", heading)


def code_blocks(text: str) -> list[str]:
    return _FENCED_BLOCK.findall(text)


def replace_code_blocks(text: str, blocks: list[str]) -> str:
    """코드블록을 차례대로 바꿔 끼운다. 수가 같아야 한다."""
    remaining = iter(blocks)
    return _FENCED_BLOCK.sub(lambda _: next(remaining), text)


def image_paths(text: str) -> list[str]:
    return _IMAGE_PATH.findall(_FENCED_BLOCK.sub("", text))
