"""글 폴더의 파일을 읽어 목록과 화면이 쓰는 글 정보를 DB 에 맞춘다."""

from typing import Any

from app.formats import get_format_registry
from app.models.article import Article
from app.utils.file_manager import (
    CONTENT_FILE,
    META_FILE,
    OUTLINE_FILE,
    REFERENCES_FILE,
    THUMBNAIL_FILE,
    FileManager,
)
from app.utils.markdown import reading_length, split_sections
from app.utils.tags import clean_tags

MAX_TAGS = 20


def sync_from_files(article: Article, files: FileManager) -> None:
    slug = article.slug
    _sync_meta(article, files.read_object(slug, META_FILE))
    article.reference_count = len(files.read_rows(slug, REFERENCES_FILE))
    if isinstance(outline := files.read_object(slug, OUTLINE_FILE).get("outline"), list):
        article.section_count = len(outline)

    if content := files.read_text(slug, CONTENT_FILE):
        count_body(article, content, files)
    if (files.images_dir(slug) / THUMBNAIL_FILE).exists():
        article.thumbnail_path = f"{slug}/images/{THUMBNAIL_FILE}"


def count_body(article: Article, content: str, files: FileManager) -> None:
    for name, count in body_counts(article.slug, content, files).items():
        setattr(article, name, count)


def body_counts(slug: str, content: str, files: FileManager) -> dict[str, int]:
    """저장된 본문의 글자, 섹션, 그림 수. 사람이 고친 본문은 아웃라인과 다를 수 있다."""
    return {
        "word_count": reading_length(content),
        "section_count": len(split_sections(content)),
        "image_count": len(files.list_images(slug)),
    }


def tags_of(article: Article, meta: dict[str, Any]) -> list[str]:
    """글의 태그. 옛 글은 meta.json 에만 있을 수 있다."""
    return article.tags or clean_tags(meta.get("seo_keywords") or [])


def _sync_meta(article: Article, meta: dict[str, Any]) -> None:
    if isinstance(tags := meta.get("seo_keywords"), list):
        article.tags = clean_tags(tags)[:MAX_TAGS]
    article.category = article.category or meta.get("category", "")
    if meta.get("format_id") in get_format_registry().format_ids:
        article.format_id = meta["format_id"]
    if meta.get("title") and article.title == article.topic:
        article.title = meta["title"]
