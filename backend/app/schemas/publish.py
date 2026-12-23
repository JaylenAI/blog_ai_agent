from enum import StrEnum

from pydantic import BaseModel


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
    status: str
