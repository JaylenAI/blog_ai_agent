"""글에 들어가는 그림 가운데 PNG 로 다시 그려야 하는 것을 찾고 이름을 정한다.

Mermaid 는 코드이고 SVG 는 올릴 수 없는 블로그가 있어, 발행할 때는 둘 다 PNG 로 바꾼다.
파일 이름은 내용으로 정한다. 글을 고치면 이름이 달라지므로 옛 그림이 섞이지 않는다.
"""

import hashlib
from dataclasses import dataclass

from app.publishers.html_converter import markdown_to_html
from app.utils.markdown import section_heading, split_sections, without_number

MERMAID = "mermaid"
KEY_LENGTH = 16


@dataclass(frozen=True)
class DiagramSource:
    name: str
    code: str
    # 그림이 보이지 않을 때 읽는 설명
    alt: str

    @property
    def key(self) -> str:
        return drawing_key(self.code)


def drawing_key(source: str) -> str:
    return hashlib.sha256(source.strip().encode()).hexdigest()[:KEY_LENGTH]


def find_diagrams(content: str) -> list[DiagramSource]:
    """변환기가 코드 블록으로 읽는 것과 같은 기준으로 찾는다."""
    found: list[DiagramSource] = []
    title = ""

    def collect(lang: str, code: str) -> None:
        if lang == MERMAID and code.strip():
            name = f"다이어그램 {len(found) + 1}"
            alt = f"{title} 다이어그램" if title else name
            found.append(DiagramSource(name=name, code=code, alt=alt))

    for section in split_sections(content) or [content]:
        title = without_number(section_heading(section).lstrip("# "))
        markdown_to_html(section, render_code=collect)
    return found
