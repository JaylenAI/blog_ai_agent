import base64
import mimetypes
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import unquote

from app.config import settings
from app.exceptions import InvalidStateError, NotFoundError
from app.models.article import Article
from app.publishers.drawings import MERMAID, DiagramSource, drawing_key, find_diagrams
from app.publishers.html_converter import convert_for_tistory
from app.schemas.publish import (
    DrawingStyle,
    ImageMode,
    PublishKit,
    PublishKitDiagram,
    PublishKitImage,
    ReferenceItem,
)
from app.services.article_metadata import tags_of
from app.services.user_settings import UserSettings
from app.utils.clock import blog_time
from app.utils.file_manager import (
    CONTENT_FILE,
    META_FILE,
    REFERENCES_FILE,
    THUMBNAIL_FILE,
    FileManager,
)
from app.utils.markdown import strip_wrapping_code_fence
from app.utils.text import count_characters

EXPORT_FILE = "tistory.html"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"

_IMAGE_PREFIX = "images/"
_DRAWING_PREFIX = "drawings/"


class PublishService:
    """발행에 쓰는 것은 저장해 둔 결과가 아니라 언제나 지금 본문에서 만든다."""

    def __init__(
        self, file_manager: FileManager, user_settings: UserSettings | None = None
    ) -> None:
        self._fm = file_manager
        self._user_settings = user_settings or UserSettings()

    def html(
        self, slug: str, *, mode: ImageMode = ImageMode.EMBED, article: Article | None = None
    ) -> str | None:
        content = self._content(slug)
        if not content:
            return None
        diagrams = {d.key: d for d in find_diagrams(content)}
        profile = self._user_settings.profile
        return convert_for_tistory(
            content,
            self._meta(slug, article),
            author=profile.author,
            blog_name=profile.blog_name,
            blog_home=profile.blog_url,
            render_code=lambda lang, code: self._diagram_html(slug, diagrams, lang, code),
            image_source=lambda src: self._image_source(slug, src, mode),
        )

    def export_html(self, slug: str) -> None:
        if html := self.html(slug):
            self._fm.write_text(slug, EXPORT_FILE, html)

    def refresh_export(self, slug: str) -> None:
        """이미 내보낸 글이면 고친 본문으로 다시 만든다."""
        if self._fm.exists(slug, EXPORT_FILE):
            self.export_html(slug)

    def diagrams(self, slug: str) -> list[DiagramSource]:
        return find_diagrams(self._content(slug) or "")

    def references(self, slug: str) -> list[ReferenceItem]:
        return [
            ReferenceItem(
                url=row["url"],
                title=row.get("title", ""),
                summary=row.get("summary", ""),
                relevance_score=float(row.get("relevance_score", 0)),
                source_type=row.get("source_type", ""),
            )
            for row in self._fm.read_rows(slug, REFERENCES_FILE)
            if row.get("url")
        ]

    def kit(self, article: Article, base_url: str) -> PublishKit:
        """base_url 은 이 글의 API 주소다. 그림 주소를 그 아래로 만든다."""
        slug = article.slug
        meta = self._fm.read_object(slug, META_FILE)
        markdown = self._content(slug)
        return PublishKit(
            title=article.title or article.topic,
            category=article.category or meta.get("category", ""),
            tags=tags_of(article, meta),
            markdown=markdown,
            images=[self._kit_image(slug, name, base_url) for name in self._fm.list_images(slug)],
            diagrams=[
                PublishKitDiagram(
                    name=diagram.name,
                    content=diagram.code,
                    drawing_key=diagram.key,
                    drawing_url=self._drawing_url(slug, diagram.key, base_url),
                )
                for diagram in find_diagrams(markdown or "")
            ],
            drawing_style=DrawingStyle(
                theme=settings.diagram_theme,
                background=settings.diagram_background,
                width=settings.diagram_width,
                padding=settings.diagram_padding,
                max_scale=settings.diagram_max_scale,
            ),
            references=self.references(slug),
            thumbnail_url=(
                f"{base_url}/images/{THUMBNAIL_FILE}" if article.thumbnail_path else None
            ),
            word_count=count_characters(markdown or ""),
            status=article.status,
            published_url=article.published_url,
            published_at=article.published_at,
        )

    def save_drawing(self, slug: str, key: str, png: bytes) -> None:
        """브라우저가 그린 그림을 받는다. 지금 글에 있는 그림만, PNG 만 받는다."""
        if not png.startswith(PNG_SIGNATURE):
            raise InvalidStateError("PNG 그림만 저장할 수 있습니다")
        if key not in self._drawable_keys(slug):
            raise NotFoundError("이 글에 없는 그림입니다. 글이 바뀌었으면 다시 열어 주세요")
        path = self._fm.drawing_path(slug, key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(png)

    def drawing(self, slug: str, key: str) -> Path:
        path = self._fm.drawing_path(slug, key)
        if not path.is_file():
            raise NotFoundError("아직 그리지 않은 그림입니다")
        return path

    def _content(self, slug: str) -> str | None:
        """예전 글에는 본문 전체가 코드 블록 하나로 감싸여 저장된 것이 있다."""
        content = self._fm.read_text(slug, CONTENT_FILE)
        return strip_wrapping_code_fence(content) if content else content

    def _drawable_keys(self, slug: str) -> set[str]:
        keys = {diagram.key for diagram in self.diagrams(slug)}
        for name in self._fm.list_images(slug):
            if key := self._svg_key(slug, name):
                keys.add(key)
        return keys

    def _svg_key(self, slug: str, name: str) -> str | None:
        path = self._fm.image_path(slug, name)
        if path is None or path.suffix.lower() != ".svg":
            return None
        return drawing_key(path.read_text(encoding="utf-8", errors="replace"))

    def _kit_image(self, slug: str, name: str, base_url: str) -> PublishKitImage:
        key = self._svg_key(slug, name)
        return PublishKitImage(
            name=name,
            url=f"{base_url}/images/{name}",
            drawing_key=key,
            drawing_url=self._drawing_url(slug, key, base_url) if key else None,
        )

    def _drawing_url(self, slug: str, key: str, base_url: str) -> str | None:
        exists = self._fm.drawing_path(slug, key).is_file()
        return f"{base_url}/drawings/{key}" if exists else None

    def _meta(self, slug: str, article: Article | None) -> dict[str, Any]:
        meta = self._fm.read_object(slug, META_FILE)
        if article is None:
            return meta
        meta = {
            **meta,
            "title": article.title or meta.get("title", article.topic),
            "category": article.category or meta.get("category", ""),
            "seo_keywords": tags_of(article, meta),
        }
        if article.published_url:
            meta["blog_url"] = article.published_url
        if article.published_at:
            meta.setdefault("date_published", blog_time(article.published_at))
        return meta

    def _diagram_html(
        self, slug: str, diagrams: dict[str, DiagramSource], lang: str, code: str
    ) -> str | None:
        diagram = diagrams.get(drawing_key(code)) if lang == MERMAID else None
        if diagram is None or not self._fm.drawing_path(slug, diagram.key).is_file():
            return None
        src = f"{_DRAWING_PREFIX}{diagram.key}"
        return f'<figure><img src="{src}" alt="{escape(diagram.name)}" loading="lazy"></figure>'

    def _image_source(self, slug: str, src: str, mode: ImageMode) -> str | None:
        if src.startswith(("http://", "https://", "data:")):
            return src
        path = self._local_image(slug, unquote(src))
        if path is None or mode is ImageMode.PLACEHOLDER:
            return None
        return _data_uri(path)

    def _local_image(self, slug: str, src: str) -> Path | None:
        if src.startswith(_DRAWING_PREFIX):
            path = self._fm.drawing_path(slug, src.removeprefix(_DRAWING_PREFIX))
            return path if path.is_file() else None
        name = src.removeprefix(_IMAGE_PREFIX)
        if key := self._svg_key(slug, name):
            drawn = self._fm.drawing_path(slug, key)
            if drawn.is_file():
                return drawn
        return self._fm.image_path(slug, name)


def _data_uri(path: Path) -> str:
    media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return f"data:{media_type};base64,{base64.b64encode(path.read_bytes()).decode()}"
