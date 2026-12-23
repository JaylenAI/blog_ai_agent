from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field

from app.models.article import ArticleStatus
from app.utils.tags import Tags

MAX_PAGE = 1_000_000

# 사람이 고를 수 있는 상태. 나머지는 생성 과정이 정한다.
ManualStatus = Literal[ArticleStatus.DRAFT, ArticleStatus.READY, ArticleStatus.PUBLISHED]


class ArticleSort(StrEnum):
    """RELEVANCE 는 제목에 검색어가 있는 글을 앞에 둔다. 검색어가 없으면 최신순과 같다."""

    RELEVANCE = "relevance"
    NEWEST = "newest"
    OLDEST = "oldest"
    NAME = "name"


class ArticleQuery(BaseModel):
    """글 목록을 거르고 줄 세우는 조건. 상태를 비우면 모든 상태를 담는다."""

    q: str = Field(default="", max_length=200)
    status: list[ArticleStatus] = []
    sort: ArticleSort = ArticleSort.RELEVANCE
    page: int = Field(default=1, ge=1, le=MAX_PAGE)
    limit: int = Field(default=20, ge=1, le=100)

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.limit


class ArticleCreate(BaseModel):
    topic: str = Field(..., min_length=2, max_length=500)
    title: str = Field(default="", max_length=200)
    category: str = Field(default="", max_length=100)
    format_id: str = Field(default="concept", max_length=50)


class ArticleUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    category: str | None = Field(default=None, max_length=100)
    status: ManualStatus | None = None
    word_count: int | None = None
    image_count: int | None = None
    tags: Tags | None = None
    reference_count: int | None = None
    section_count: int | None = None
    thumbnail_path: str | None = None


class ArticleResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    slug: str
    title: str
    topic: str
    category: str
    format_id: str
    length: str
    status: ArticleStatus
    content_path: str
    word_count: int
    image_count: int
    tags: list[str]
    reference_count: int
    section_count: int
    thumbnail_path: str
    published_at: datetime | None = None
    published_url: str = ""
    scheduled_at: datetime | None = None
    extra_meta: dict = {}
    created_at: datetime
    updated_at: datetime


class ArticleListItem(ArticleResponse):
    # 검색어가 제목이 아니라 본문에 있을 때, 그 앞뒤 문장.
    excerpt: str | None = None


class ArticleStats(BaseModel):
    total: int
    total_words: int
    # 글이 한 편도 없는 상태도 0 으로 담는다.
    by_status: dict[ArticleStatus, int]


class ArticleListResponse(BaseModel):
    items: list[ArticleListItem]
    total: int
    page: int
    limit: int
    # 서버가 켜진 뒤 색인을 채우는 중이면 검색 결과가 덜 나올 수 있다.
    indexing: bool = False
