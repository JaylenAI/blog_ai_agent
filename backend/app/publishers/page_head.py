"""검색 엔진과 공유 미리보기가 읽는 부분. 무엇을 넣을지는 스타일 가이드의 SEO 규칙이 정한다."""

import json
import re
from html import escape, unescape
from typing import Any

from app.utils.clock import blog_time, utc_now
from app.utils.markdown import reading_length

MAX_META_KEYWORDS = 10
MIN_DESCRIPTION = 100
MAX_DESCRIPTION = 150

_PARAGRAPH = re.compile(r"<p>(.*?)</p>", re.DOTALL)
_TAG = re.compile(r"<[^>]+>")
_SENTENCE_END = re.compile(r"(?<=[.?!])\s+")


def build_head(
    content: str, body: str, meta: dict[str, Any], *, author: str, blog_name: str, blog_home: str
) -> str:
    """content 는 마크다운 본문, body 는 그것을 바꾼 HTML 이다."""
    title = meta.get("title", "")
    description = meta.get("description") or describe(body) or title
    tags = _meta_tags(title, description, meta)
    return f"{tags}\n{_json_ld(content, title, description, meta, author, blog_name, blog_home)}"


def describe(body: str) -> str:
    """도입부의 문장을 상한까지 이어 붙인다. 문장으로 끊어 너무 짧으면 낱말 사이에서 자른다."""
    described = ""
    for paragraph in _PARAGRAPH.finditer(body):
        text = " ".join(unescape(_TAG.sub("", paragraph[1])).split())
        for sentence in _SENTENCE_END.split(text):
            joined = f"{described} {sentence}".strip()
            if len(joined) > MAX_DESCRIPTION:
                cut = joined[: MAX_DESCRIPTION - 1].rsplit(" ", 1)[0]
                return described if len(described) >= MIN_DESCRIPTION else f"{cut}…"
            described = joined
    return described


def _meta_tags(title: str, description: str, meta: dict[str, Any]) -> str:
    image = meta.get("og_image", "")
    tags = [
        ("name", "description", description),
        ("name", "keywords", _keywords(meta)),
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


def _json_ld(
    content: str,
    title: str,
    description: str,
    meta: dict[str, Any],
    author: str,
    blog_name: str,
    blog_home: str,
) -> str:
    now = blog_time(utc_now())
    optional = {
        "articleSection": meta.get("category"),
        "mainEntityOfPage": meta.get("blog_url")
        and {"@type": "WebPage", "@id": meta["blog_url"]},
        "image": meta.get("og_image"),
    }
    data = {
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "headline": title,
        "description": description,
        "datePublished": meta.get("date_published", now),
        "dateModified": now,
        "author": {"@type": "Person", "name": author, **({"url": blog_home} if blog_home else {})},
        "publisher": {"@type": "Organization", "name": blog_name},
        "keywords": _keywords(meta),
        "wordCount": reading_length(content),
        **{key: value for key, value in optional.items() if value},
    }
    # 제목에 </script> 가 있어도 태그가 닫히지 않게 한다.
    body = json.dumps(data, ensure_ascii=False, indent=2).replace("<", "\\u003c")
    return f'<script type="application/ld+json">\n{body}\n</script>'


def _keywords(meta: dict[str, Any]) -> str:
    return ", ".join((meta.get("seo_keywords") or [])[:MAX_META_KEYWORDS])
