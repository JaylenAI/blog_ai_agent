from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, Field

from app.exceptions import NotFoundError
from app.formats import get_format_registry
from app.formats.registry import DEFAULT_FORMAT
from app.models.article import ArticleStatus
from app.schemas.common import Page, PageQuery
from app.utils.tags import Tags

# 가장 긴 글(15,000자 이상)의 열 배가 넘는다. 잘못 붙여 넣은 파일만 막는다.
CONTENT_MAX_LENGTH = 200_000

# 사람이 고를 수 있는 상태. 나머지는 생성 과정이 정한다.
ManualStatus = Literal[ArticleStatus.DRAFT, ArticleStatus.READY, ArticleStatus.PUBLISHED]


def _known_format(format_id: str) -> str:
    try:
        return get_format_registry().require(format_id).id
    except NotFoundError as e:
        raise ValueError(str(e)) from e


FormatId = Annotated[str, AfterValidator(_known_format)]


class ArticleSort(StrEnum):
    """RELEVANCE 는 제목에 검색어가 있는 글을 앞에 둔다. 검색어가 없으면 최신순과 같다."""

    RELEVANCE = "relevance"
    NEWEST = "newest"
    OLDEST = "oldest"
    LONGEST = "longest"
    NAME = "name"


SearchText = Annotated[str, Field(max_length=200)]


class ArticleQuery(PageQuery):
    """글 목록을 거르고 줄 세우는 조건. 상태를 비우면 모든 상태를 담는다."""

    q: SearchText = ""
    status: list[ArticleStatus] = []
    sort: ArticleSort = ArticleSort.RELEVANCE


class ArticleCreate(BaseModel):
    topic: str = Field(..., min_length=2, max_length=500)
    title: str = Field(default="", max_length=200)
    category: str = Field(default="", max_length=100)
    format_id: FormatId = DEFAULT_FORMAT


class ArticleUpdate(BaseModel):
    """사람이 고치는 칸. 글자 수와 그림 수처럼 서버가 세는 값은 받지 않는다."""

    title: str | None = Field(default=None, max_length=200)
    category: str | None = Field(default=None, max_length=100)
    status: ManualStatus | None = None
    tags: Tags | None = None


class ContentUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=CONTENT_MAX_LENGTH)
    # 앞서 저장하고 받은 revision. 같은 편집을 이어 저장하면 이전 판을 또 남기지 않는다.
    continues: str = Field(default="", max_length=64)


class SavedContent(BaseModel):
    word_count: int
    # 저장한 본문의 지문. 이어서 저장할 때 continues 로 다시 보낸다.
    revision: str


class RestoredContent(BaseModel):
    restored: Literal[True] = True
    word_count: int


class DeletedArticle(BaseModel):
    deleted: Literal[True] = True


class ArticleVersion(BaseModel):
    """고치기 전에 남겨 둔 본문 하나."""

    version_id: str
    timestamp: datetime
    size: int
    word_count: int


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
    extra_meta: dict[str, Any] = {}
    created_at: datetime
    updated_at: datetime


class ArticleListItem(ArticleResponse):
    # 검색어가 제목에 없을 때, 찾은 자리(본문 · 주제 · 태그 · 분류)의 앞뒤 문장.
    excerpt: str | None = None


class ArticleStatsQuery(BaseModel):
    q: SearchText = ""


class ArticleStats(BaseModel):
    total: int
    total_words: int
    # 글이 한 편도 없는 상태도 0 으로 담는다.
    by_status: dict[ArticleStatus, int]


class ArticleListResponse(Page[ArticleListItem]):
    # 서버가 켜진 뒤 색인을 채우는 중이면 검색 결과가 덜 나올 수 있다.
    indexing: bool = False
