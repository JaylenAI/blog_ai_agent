from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field

from app.schemas.article import ManualStatus
from app.utils.tags import Tags

LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR"]


def _with_scheme(url: str) -> str:
    """주소창에서 복사하면 https:// 가 빠지기 쉽다."""
    trimmed = url.strip().rstrip("/")
    if not trimmed or trimmed.startswith(("http://", "https://")):
        return trimmed
    return f"https://{trimmed}"


class ProfileSettings(BaseModel):
    """글쓴이와 블로그. 화면, 썸네일, 발행 HTML 이 모두 이 값을 쓴다."""

    author: str = Field(max_length=60)
    blog_name: str = Field(max_length=60)
    blog_url: Annotated[str, Field(max_length=300), AfterValidator(_with_scheme)] = ""
    avatar_initials: str = Field(default="", max_length=4)


class ObsidianSettings(BaseModel):
    vault_path: str = ""
    frontmatter_tags: list[str] = Field(default_factory=lambda: ["blog/published"])
    auto_save: bool = True


# 고쳐 쓸수록 느는 점수는 줄고 시간은 그대로 든다. 스타일 가이드가 정한 상한이다.
REWRITE_LIMIT = 2


class GeneralSettings(BaseModel):
    stage_timeout: int = Field(ge=60, le=7200)
    image_generation_enabled: bool
    max_images_per_article: int = Field(ge=0, le=10)
    max_rewrites: int = Field(ge=0, le=REWRITE_LIMIT)
    log_level: LogLevel


class BrandPersona(BaseModel):
    name: str = Field(default="기본", max_length=60)
    tone: str = Field(default="격식체", max_length=60)
    writing_style: str = Field(default="기술 블로그 전문가", max_length=200)
    target_audience: str = Field(default="AI/개발 분야 종사자", max_length=200)
    vocabulary_level: str = Field(default="전문가", max_length=60)
    emoji_usage: bool = False
    first_person: str = Field(default="필자", max_length=20)


class BatchUpdateRequest(BaseModel):
    article_ids: list[int] = Field(max_length=1000)
    category: str | None = Field(default=None, max_length=100)
    tags: Tags | None = None
    status: ManualStatus | None = None


class BatchUpdateResult(BaseModel):
    updated: int
    # 그 사이에 지워진 글.
    not_found: list[int]
    # 만들고 있어 상태를 바꿀 수 없는 글. 다른 값도 고치지 않는다.
    being_written: list[int]
