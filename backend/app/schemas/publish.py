from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, HttpUrl, field_validator

from app.models.article import PUBLISHED_URL_LENGTH, ArticleStatus
from app.schemas.article import ArticleResponse
from app.utils.links import post_url


class ImageMode(StrEnum):
    """발행용 HTML 에 그림을 넣는 방식."""

    EMBED = "embed"
    PLACEHOLDER = "placeholder"


class PublishKitImage(BaseModel):
    name: str
    url: str
    # SVG 만 값이 있다. drawing_url 이 비어 있으면 아직 PNG 로 그리지 않은 것이다.
    drawing_key: str | None = None
    drawing_url: str | None = None


class PublishKitDiagram(BaseModel):
    name: str
    content: str
    drawing_key: str
    drawing_url: str | None = None


class DrawingStyle(BaseModel):
    theme: str
    background: str
    width: int
    padding: int
    max_scale: float


class ReferenceItem(BaseModel):
    url: str
    title: str
    summary: str
    relevance_score: float
    source_type: str


class PublishKit(BaseModel):
    title: str
    category: str
    tags: list[str]
    markdown: str | None
    images: list[PublishKitImage]
    diagrams: list[PublishKitDiagram]
    drawing_style: DrawingStyle
    references: list[ReferenceItem]
    thumbnail_url: str | None
    word_count: int
    status: ArticleStatus
    published_url: str
    published_at: datetime | None


class SavedDrawing(BaseModel):
    url: str


class SavedNote(BaseModel):
    """볼트에 저장한 노트."""

    path: str
    name: str


class PublicationInput(BaseModel):
    """블로그에 올린 글의 주소."""

    url: HttpUrl

    @field_validator("url")
    @classmethod
    def _points_at_a_post(cls, url: HttpUrl) -> HttpUrl:
        if len(post_url(str(url))) > PUBLISHED_URL_LENGTH:
            raise ValueError(f"{PUBLISHED_URL_LENGTH}자까지 쓸 수 있습니다")
        return url

    @property
    def address(self) -> str:
        return post_url(str(self.url))


class PublicationResult(BaseModel):
    article: ArticleResponse
    # 저장해 둔 Obsidian 노트의 상태를 바꾸지 못한 이유. 발행 기록 자체는 남았다.
    obsidian_error: str = ""
