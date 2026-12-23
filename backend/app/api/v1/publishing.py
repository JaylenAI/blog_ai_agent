"""글 하나를 발행하는 데 필요한 것 — 발행 준비 묶음, HTML, 그림, Obsidian 저장."""

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from app.config import settings
from app.dependencies import (
    get_article_or_404,
    get_file_manager,
    get_publish_service,
    get_user_settings,
)
from app.models.article import Article
from app.schemas.common import ApiResponse
from app.schemas.publish import ImageMode, PublishKit, ReferenceItem
from app.services.obsidian_service import ObsidianService
from app.services.publish_service import PublishService
from app.services.user_settings import UserSettings
from app.utils.file_manager import FileManager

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
        raise HTTPException(status_code=404, detail="아직 만들어진 본문이 없습니다")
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
) -> ApiResponse[dict]:
    png = bytearray()
    async for chunk in request.stream():
        png += chunk
        if len(png) > settings.drawing_max_bytes:
            raise HTTPException(status_code=413, detail="그림이 너무 큽니다")
    await run_in_threadpool(service.save_drawing, article.slug, key, bytes(png))
    return ApiResponse(success=True, data={"url": f"{_article_url(article)}/drawings/{key}"})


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


@router.post("/{article_id}/save-obsidian")
async def save_to_obsidian(
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[dict]:
    note = await run_in_threadpool(
        ObsidianService(fm, user_settings.obsidian).save_article,
        article.slug,
        title=article.title,
        published_url=article.published_url or "",
    )
    return ApiResponse(success=True, data={"path": str(note), "name": note.name})
