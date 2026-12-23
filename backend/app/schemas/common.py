from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")

# 이보다 뒤쪽은 SQLite 정수 범위를 넘을 수 있다. 여기까지 찾아볼 일도 없다.
MAX_PAGE = 1_000_000


class PageQuery(BaseModel):
    """목록을 한 쪽씩 달라는 요청."""

    page: int = Field(default=1, ge=1, le=MAX_PAGE)
    limit: int = Field(default=20, ge=1, le=100)

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.limit


class Page(BaseModel, Generic[T]):
    """목록 한 쪽. total 은 조건에 맞는 전체 수다."""

    items: list[T]
    total: int
    page: int
    limit: int


class ApiResponse(BaseModel, Generic[T]):
    success: bool
    data: T | None = None
    error: str | None = None
