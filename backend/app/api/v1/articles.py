from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import FileResponse, PlainTextResponse

from app.dependencies import (
    get_article_service,
    get_content_service,
    get_file_manager,
    get_pipeline_service,
)
from app.formats import get_format_registry
from app.schemas.article import (
    ArticleCreate,
    ArticleListResponse,
    ArticleQuery,
    ArticleResponse,
    ArticleStats,
    ArticleUpdate,
)
from app.schemas.common import ApiResponse
from app.schemas.validation import ValidationReport
from app.services.article_service import ArticleService
from app.services.content_service import ContentService
from app.services.pipeline_service import PipelineService
from app.utils.file_manager import FileManager

router = APIRouter()

# 그림 주소를 직접 열어도 그 안의 스크립트가 돌거나 밖으로 요청이 나가지 않는다.
IMAGE_HEADERS = {
    "Cache-Control": "public, max-age=3600",
    "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    "X-Content-Type-Options": "nosniff",
}


@router.post("", status_code=201)
async def create_article(
    data: ArticleCreate,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleResponse]:
    if data.format_id:
        registry = get_format_registry()
        if data.format_id not in registry.format_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Unknown format_id: {data.format_id}. "
                f"Available: {', '.join(sorted(registry.format_ids))}",
            )
    article = await service.create(data)
    return ApiResponse(
        success=True,
        data=ArticleResponse.model_validate(article),
    )


@router.get("")
async def list_articles(
    query: Annotated[ArticleQuery, Query()],
    request: Request,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleListResponse]:
    """제목과 본문에서 찾고, 상태로 거르고, 한 쪽씩 돌려준다."""
    found = await service.search(query)
    found.indexing = request.app.state.search_index.busy
    return ApiResponse(success=True, data=found)


@router.get("/stats")
async def article_stats(
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleStats]:
    return ApiResponse(success=True, data=await service.stats())


@router.get("/{article_id}")
async def get_article(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleResponse]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return ApiResponse(
        success=True,
        data=ArticleResponse.model_validate(article),
    )


@router.patch("/{article_id}")
async def update_article(
    article_id: int,
    data: ArticleUpdate,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleResponse]:
    article = await service.update(article_id, data)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return ApiResponse(
        success=True,
        data=ArticleResponse.model_validate(article),
    )


@router.get("/{article_id}/content", response_model=None)
async def get_article_content(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> Response:
    """본문. 아직 쓰지 않은 글이면 비어 있다고(204) 답한다."""
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    content = fm.read_text(article.slug, "final.md")
    if content is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")


@router.put("/{article_id}/content")
async def update_article_content(
    article_id: int,
    body: dict,
    service: ArticleService = Depends(get_article_service),
    contents: ContentService = Depends(get_content_service),
) -> ApiResponse[dict]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    content = body.get("content", "")
    if not content:
        raise HTTPException(status_code=400, detail="Content is required")
    word_count = await contents.save(article, content)
    return ApiResponse(success=True, data={"word_count": word_count})


@router.get("/{article_id}/validations")
async def get_article_validations(
    article_id: int,
    service: PipelineService = Depends(get_pipeline_service),
) -> ApiResponse[ValidationReport | None]:
    """가장 최근 검증 결과. 검증한 적이 없으면 data 가 null 이다."""
    return ApiResponse(success=True, data=await service.get_article_report(article_id))


@router.get("/{article_id}/images")
async def list_article_images(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[list[str]]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    images = fm.list_images(article.slug)
    return ApiResponse(success=True, data=images)


@router.get("/{article_id}/images/{filename}")
async def get_article_image(
    article_id: int,
    filename: str,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> FileResponse:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")

    image_path = fm.image_path(article.slug, filename)
    if image_path is None:
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(image_path, headers=IMAGE_HEADERS)


@router.delete("/{article_id}")
async def delete_article(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[dict]:
    deleted = await service.delete(article_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Article not found")
    return ApiResponse(success=True, data={"deleted": True})


@router.get("/{article_id}/versions")
async def list_versions(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[list[dict]]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    versions = fm.list_versions(article.slug)
    return ApiResponse(success=True, data=versions)


@router.get("/{article_id}/versions/{version_id}")
async def get_version_content(
    article_id: int,
    version_id: str,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> PlainTextResponse:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    content = fm.get_version_content(article.slug, version_id)
    if content is None:
        raise HTTPException(status_code=404, detail="Version not found")
    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")


@router.post("/{article_id}/versions/{version_id}/restore")
async def restore_version(
    article_id: int,
    version_id: str,
    service: ArticleService = Depends(get_article_service),
    contents: ContentService = Depends(get_content_service),
) -> ApiResponse[dict]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    word_count = await contents.restore(article, version_id)
    if word_count is None:
        raise HTTPException(status_code=404, detail="Version not found")
    return ApiResponse(success=True, data={"restored": True, "word_count": word_count})
