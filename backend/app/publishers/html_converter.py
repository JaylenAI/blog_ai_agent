import json
from datetime import UTC, datetime
from html import escape
from zoneinfo import ZoneInfo

from app.config import settings
from app.publishers.html_sanitizer import ImageSource, sanitize_html
from app.publishers.markdown_blocks import CodeRenderer, MarkdownBlocks

MAX_META_KEYWORDS = 10


def markdown_to_html(
    content: str,
    *,
    render_code: CodeRenderer | None = None,
    image_source: ImageSource | None = None,
) -> str:
    return sanitize_html(MarkdownBlocks(render_code).render(content), image_source=image_source)


def convert_for_tistory(
    content: str,
    meta: dict,
    *,
    author: str,
    blog_name: str,
    render_code: CodeRenderer | None = None,
    image_source: ImageSource | None = None,
) -> str:
    title = meta.get("title", "")
    head = f"{_build_meta_tags(title, meta)}\n{_build_json_ld(title, meta, author, blog_name)}"
    body = markdown_to_html(content, render_code=render_code, image_source=image_source)
    return f"{head}\n{body}"


def _build_meta_tags(title: str, meta: dict) -> str:
    description = meta.get("description", title)
    keywords = ", ".join(meta.get("seo_keywords", [])[:MAX_META_KEYWORDS])
    image = meta.get("og_image", "")
    tags = [
        ("name", "description", description),
        ("name", "keywords", keywords),
        ("property", "og:type", "article"),
        ("property", "og:title", title),
        ("property", "og:description", description),
        ("property", "og:url", meta.get("blog_url", "")),
        ("property", "og:image", image),
        ("name", "twitter:card", "summary_large_image"),
        ("name", "twitter:title", title),
        ("name", "twitter:description", description),
        ("name", "twitter:image", image),
    ]
    optional = {"og:url", "og:image", "twitter:image"}
    return "\n".join(
        f'<meta {attr}="{name}" content="{escape(value)}">'
        for attr, name, value in tags
        if value or name not in optional
    )


def _build_json_ld(title: str, meta: dict, author: str, blog_name: str) -> str:
    now = blog_time(datetime.now(UTC))
    published = meta.get("date_published", now)
    ld: dict = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": title,
        "description": meta.get("description", title),
        "author": {"@type": "Person", "name": meta.get("author", author)},
        "publisher": {
            "@type": "Organization",
            "name": meta.get("publisher_name", blog_name),
        },
        "datePublished": published,
        "dateModified": meta.get("date_modified", now),
        "keywords": meta.get("seo_keywords", []),
    }
    if meta.get("blog_url"):
        ld["mainEntityOfPage"] = {"@type": "WebPage", "@id": meta["blog_url"]}
    if meta.get("og_image"):
        ld["image"] = meta["og_image"]
    if meta.get("author_url"):
        ld["author"]["url"] = meta["author_url"]

    # 제목에 </script> 가 있어도 태그가 닫히지 않게 한다.
    body = json.dumps(ld, ensure_ascii=False, indent=2).replace("<", "\\u003c")
    return f'<script type="application/ld+json">\n{body}\n</script>'


def blog_time(moment: datetime) -> str:
    """블로그가 쓰는 시간대로 적는다. DB 는 시간대 없이 UTC 로 저장한다."""
    aware = moment if moment.tzinfo else moment.replace(tzinfo=UTC)
    return aware.astimezone(ZoneInfo(settings.blog_timezone)).isoformat(timespec="seconds")
