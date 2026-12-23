from datetime import datetime
from typing import Annotated, Self

from pydantic import AfterValidator, BaseModel

from app.models.article import Article, ArticleStatus
from app.utils.clock import from_blog_time


class ScheduleRequest(BaseModel):
    scheduled_at: Annotated[datetime, AfterValidator(from_blog_time)]


class CalendarEntry(BaseModel):
    article_id: int
    title: str
    topic: str
    status: ArticleStatus
    scheduled_at: datetime | None
    published_at: datetime | None

    @classmethod
    def of(cls, article: Article) -> Self:
        return cls(
            article_id=article.id,
            title=article.title,
            topic=article.topic,
            status=article.status,
            scheduled_at=article.scheduled_at,
            published_at=article.published_at,
        )
