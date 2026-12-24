"""글의 대표 그림."""

from functools import cache
from html import escape
from pathlib import Path
from string import Template

from app.schemas.settings import ProfileSettings
from app.utils.browser import take_screenshot
from app.utils.file_manager import THUMBNAIL_FILE, FileManager

# 블로그 · SNS 가 대표 그림으로 쓰는 1.91 : 1
WIDTH, HEIGHT = 1200, 630
SOURCE_FILE = "thumbnail.html"
# 분류를 정하지 않은 글에 적는 말
DEFAULT_CATEGORY = "Tech Blog"
TEMPLATE = Path(__file__).parent / "templates" / SOURCE_FILE


@cache
def _template() -> Template:
    return Template(TEMPLATE.read_text(encoding="utf-8"))


def thumbnail_html(*, title: str, category: str, subtitle: str, profile: ProfileSettings) -> str:
    footer = [text for text in (profile.author, profile.blog_name) if text]
    return _template().substitute(
        width=WIDTH,
        height=HEIGHT,
        category=escape(category),
        title=escape(title),
        subtitle=escape(subtitle),
        footer="".join(f"<span>{escape(text)}</span>" for text in footer),
    )


async def draw_thumbnail(
    files: FileManager,
    slug: str,
    *,
    title: str,
    category: str,
    topic: str,
    profile: ProfileSettings,
) -> bool:
    """적을 내용이 지난번과 같으면 다시 그리지 않는다."""
    html = thumbnail_html(
        title=title,
        category=category or DEFAULT_CATEGORY,
        subtitle=topic if topic != title else "",
        profile=profile,
    )
    output = files.images_dir(slug) / THUMBNAIL_FILE
    source = files.drawings_dir(slug) / SOURCE_FILE
    if output.is_file() and source.is_file() and source.read_text(encoding="utf-8") == html:
        return True

    for folder in (output.parent, source.parent):
        folder.mkdir(parents=True, exist_ok=True)
    source.write_text(html, encoding="utf-8")
    return await take_screenshot(source, output, width=WIDTH, height=HEIGHT)
