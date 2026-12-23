"""글 폴더의 파일을 읽어 목록과 화면이 쓰는 글 정보를 DB 에 맞춘다."""

from app.formats import get_format_registry
from app.models.article import Article
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.tags import clean_tags
from app.utils.text import count_characters

MAX_TAGS = 20
THUMBNAIL = "thumbnail.png"


def sync_from_files(article: Article, files: FileManager) -> None:
    slug = article.slug
    meta = files.read_json(slug, "meta.json")
    if isinstance(meta, dict):
        _sync_meta(article, meta)

    references = files.read_json(slug, "references.json")
    if isinstance(references, list):
        article.reference_count = len(references)

    outline = files.read_json(slug, "outline.json")
    if isinstance(outline, dict) and isinstance(outline.get("outline"), list):
        article.section_count = len(outline["outline"])

    if content := files.read_text(slug, CONTENT_FILE):
        article.word_count = count_characters(content)

    article.image_count = len(files.list_images(slug))
    if (files.images_dir(slug) / THUMBNAIL).exists():
        article.thumbnail_path = f"{slug}/images/{THUMBNAIL}"


def tags_of(article: Article, meta: dict) -> list[str]:
    """글의 태그. 옛 글은 meta.json 에만 있을 수 있다."""
    return article.tags or clean_tags(meta.get("seo_keywords") or [])


def _sync_meta(article: Article, meta: dict) -> None:
    if isinstance(tags := meta.get("seo_keywords"), list):
        article.tags = clean_tags(tags)[:MAX_TAGS]
    article.category = article.category or meta.get("category", "")
    if meta.get("format_id") in get_format_registry().format_ids:
        article.format_id = meta["format_id"]
    if meta.get("title") and article.title == article.topic:
        article.title = meta["title"]
