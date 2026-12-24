"""시각을 다루는 규칙. 안에서는 늘 UTC 로 두고, 글에 적을 때만 블로그 시간대로 바꾼다."""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.config import settings


def utc_now() -> datetime:
    return datetime.now(UTC)


def blog_time(moment: datetime) -> str:
    """블로그가 쓰는 시간대로 적는다."""
    return moment.astimezone(_blog_zone()).isoformat(timespec="seconds")


def from_blog_time(moment: datetime) -> datetime:
    """시간대 없이 받은 시각은 블로그 시간대로 적은 것으로 읽는다."""
    return moment if moment.tzinfo else moment.replace(tzinfo=_blog_zone())


def _blog_zone() -> ZoneInfo:
    return ZoneInfo(settings.blog_timezone)
