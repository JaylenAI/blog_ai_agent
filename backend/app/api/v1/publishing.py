"""글 하나를 발행하는 데 필요한 것 — 발행 준비 묶음, HTML, 그림, Obsidian 저장."""

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from app.config import settings
from app.dependencies import (
    get_article_or_404,
    get_article_service,
    get_obsidian_service,
    get_publish_service,
)
from app.exceptions import DomainError, NotFoundError, TooLargeError
from app.models.article import Article
from app.schemas.article import ArticleResponse
from app.schemas.common import ApiResponse
from app.schemas.publish import (
    ImageMode,
    PublicationInput,
    PublicationResult,
    PublishKit,
    ReferenceItem,
    SavedDrawing,
    SavedNote,
)
from app.services.article_service import ArticleService
from app.services.obsidian_service import ObsidianService
from app.services.publish_service import PublishService
from app.utils.logger import get_logger

logger = get_logger(__name__)

router = APIRouter()

# 주소가 그림 내용으로 정해지므로 한 번 받은 그림은 바뀌지 않는다.
DRAWING_CACHE = "public, max-age=31536000, immutable"


def _article_url(article: Article) -> str:
    return f"/api/v1/articles/{article.id}"


@router.get("/{article_id}/publish-kit")
async def get_publish_kit(
    article: Article = Depends(get_article_or_404),
    service: PublishService = Depends(get_publish_service),
) -> ApiResponse[PublishKit]:
    kit = await run_in_threadpool(service.kit, article, _article_url(article))
    return ApiResponse(success=True, data=kit)


@router.get("/{article_id}/html")
async def get_article_html(
    images: ImageMode = ImageMode.EMBED,
    article: Article = Depends(get_article_or_404),
    service: PublishService = Depends(get_publish_service),
) -> ApiResponse[str]:
    html = await run_in_threadpool(service.html, article.slug, mode=images, article=article)
    if html is None:
        raise NotFoundError("아직 만들어진 본문이 없습니다")
    return ApiResponse(success=True, data=html)


@router.get("/{article_id}/references")
async def get_article_references(
    article: Article = Depends(get_article_or_404),
    service: PublishService = Depends(get_publish_service),
) -> ApiResponse[list[ReferenceItem]]:
    return ApiResponse(success=True, data=service.references(article.slug))


@router.put("/{article_id}/drawings/{key}")
async def save_drawing(
    key: str,
    request: Request,
    article: Article = Depends(get_article_or_404),
    service: PublishService = Depends(get_publish_service),
) -> ApiResponse[SavedDrawing]:
    png = bytearray()
    async for chunk in request.stream():
        png += chunk
        if len(png) > settings.drawing_max_bytes:
            raise TooLargeError("그림이 너무 큽니다")
    await run_in_threadpool(service.save_drawing, article.slug, key, bytes(png))
    url = f"{_article_url(article)}/drawings/{key}"
    return ApiResponse(success=True, data=SavedDrawing(url=url))


@router.get("/{article_id}/drawings/{key}")
async def get_drawing(
    key: str,
    article: Article = Depends(get_article_or_404),
    service: PublishService = Depends(get_publish_service),
) -> FileResponse:
    return FileResponse(
        service.drawing(article.slug, key),
        media_type="image/png",
        headers={"Cache-Control": DRAWING_CACHE},
    )


@router.put("/{article_id}/publication")
async def record_publication(
    data: PublicationInput,
    article: Article = Depends(get_article_or_404),
    articles: ArticleService = Depends(get_article_service),
    obsidian: ObsidianService = Depends(get_obsidian_service),
) -> ApiResponse[PublicationResult]:
    """블로그에 올린 주소를 적고 발행 완료로 바꾼다."""
    recorded = await articles.record_publication(article, data.address)
    return await _publication(recorded, obsidian)


@router.delete("/{article_id}/publication")
async def clear_publication(
    article: Article = Depends(get_article_or_404),
    articles: ArticleService = Depends(get_article_service),
    obsidian: ObsidianService = Depends(get_obsidian_service),
) -> ApiResponse[PublicationResult]:
    """적어 둔 주소를 지우고 발행 준비 완료로 되돌린다."""
    return await _publication(await articles.clear_publication(article), obsidian)


async def _publication(
    article: Article, obsidian: ObsidianService
) -> ApiResponse[PublicationResult]:
    error = ""
    try:
        await run_in_threadpool(
            obsidian.refresh_note,
            article.slug,
            title=article.title,
            published_url=article.published_url,
        )
    except (DomainError, OSError) as e:
        logger.error("Obsidian 노트를 고치지 못했습니다: %s", e)
        error = str(e)
    return ApiResponse(
        success=True,
        data=PublicationResult(
            article=ArticleResponse.model_validate(article), obsidian_error=error
        ),
    )


@router.post("/{article_id}/save-obsidian")
async def save_to_obsidian(
    article: Article = Depends(get_article_or_404),
    obsidian: ObsidianService = Depends(get_obsidian_service),
) -> ApiResponse[SavedNote]:
    note = await run_in_threadpool(
        obsidian.save_article,
        article.slug,
        title=article.title,
        published_url=article.published_url or "",
    )
    return ApiResponse(success=True, data=SavedNote(path=str(note), name=note.name))
