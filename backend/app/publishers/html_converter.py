from typing import Any

from app.publishers.html_sanitizer import ImageSource, sanitize_html
from app.publishers.markdown_blocks import CodeRenderer, MarkdownBlocks
from app.publishers.page_head import build_head


def markdown_to_html(
    content: str,
    *,
    render_code: CodeRenderer | None = None,
    image_source: ImageSource | None = None,
) -> str:
    return sanitize_html(MarkdownBlocks(render_code).render(content), image_source=image_source)


def convert_for_tistory(
    content: str,
    meta: dict[str, Any],
    *,
    author: str,
    blog_name: str,
    blog_home: str = "",
    render_code: CodeRenderer | None = None,
    image_source: ImageSource | None = None,
) -> str:
    body = markdown_to_html(content, render_code=render_code, image_source=image_source)
    head = build_head(content, body, meta, author=author, blog_name=blog_name, blog_home=blog_home)
    return f"{head}\n{body}"
