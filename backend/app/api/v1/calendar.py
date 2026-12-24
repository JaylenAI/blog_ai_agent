"""글마다 적어 두는 발행 예정일. Tistory 에는 사람이 직접 올리므로 저절로 발행하지는 않는다."""

from fastapi import APIRouter, Depends

from app.dependencies import get_article_or_404, get_article_service
from app.models.article import Article
from app.schemas.calendar import CalendarEntry, ScheduleRequest
from app.schemas.common import ApiResponse
from app.services.article_service import ArticleService

router = APIRouter()


@router.get("")
async def get_calendar(
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[list[CalendarEntry]]:
    """발행일이나 발행 예정일이 있는 글을 날짜순으로."""
    entries = [CalendarEntry.of(article) for article in await service.find_dated()]
    return ApiResponse(success=True, data=entries)


@router.put("/{article_id}/schedule")
async def schedule_article(
    data: ScheduleRequest,
    article: Article = Depends(get_article_or_404),
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[CalendarEntry]:
    scheduled = await service.schedule(article, data.scheduled_at)
    return ApiResponse(success=True, data=CalendarEntry.of(scheduled))


@router.delete("/{article_id}/schedule")
async def unschedule_article(
    article: Article = Depends(get_article_or_404),
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[CalendarEntry]:
    return ApiResponse(success=True, data=CalendarEntry.of(await service.schedule(article, None)))
