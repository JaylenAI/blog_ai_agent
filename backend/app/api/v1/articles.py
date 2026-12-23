from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import FileResponse, PlainTextResponse

from app.dependencies import (
    get_article_or_404,
    get_article_service,
    get_content_service,
    get_file_manager,
    get_pipeline_service,
)
from app.exceptions import NotFoundError
from app.models.article import Article
from app.schemas.article import (
    ArticleCreate,
    ArticleListResponse,
    ArticleQuery,
    ArticleResponse,
    ArticleStats,
    ArticleStatsQuery,
    ArticleUpdate,
    ArticleVersion,
    ContentUpdate,
    DeletedArticle,
    RestoredContent,
    SavedContent,
)
from app.schemas.common import ApiResponse
from app.schemas.validation import ValidationReport
from app.services.article_service import ArticleService
from app.services.content_service import ContentService
from app.services.pipeline_service import PipelineService
from app.utils.file_manager import CONTENT_FILE, FileManager

router = APIRouter()

# 그림 주소를 직접 열어도 그 안의 스크립트가 돌거나 밖으로 요청이 나가지 않는다.
IMAGE_HEADERS = {
    "Cache-Control": "public, max-age=3600",
    "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    "X-Content-Type-Options": "nosniff",
}

VERSION_NOT_FOUND = "그 버전의 본문이 없습니다"


@router.post("", status_code=201)
async def create_article(
    data: ArticleCreate,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleResponse]:
    return _article(await service.create(data))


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
    query: Annotated[ArticleStatsQuery, Query()],
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleStats]:
    return ApiResponse(success=True, data=await service.stats(query))


@router.get("/{article_id}")
async def get_article(
    article: Article = Depends(get_article_or_404),
) -> ApiResponse[ArticleResponse]:
    return _article(article)


@router.patch("/{article_id}")
async def update_article(
    data: ArticleUpdate,
    article: Article = Depends(get_article_or_404),
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleResponse]:
    return _article(await service.update(article, data))


@router.delete("/{article_id}")
async def delete_article(
    article: Article = Depends(get_article_or_404),
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[DeletedArticle]:
    await service.delete(article)
    return ApiResponse(success=True, data=DeletedArticle())


@router.get("/{article_id}/content", response_model=None)
async def get_article_content(
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
) -> Response:
    """본문. 아직 쓰지 않은 글이면 비어 있다고(204) 답한다."""
    content = fm.read_text(article.slug, CONTENT_FILE)
    if content is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    return _markdown(content)


@router.put("/{article_id}/content")
async def update_article_content(
    data: ContentUpdate,
    article: Article = Depends(get_article_or_404),
    contents: ContentService = Depends(get_content_service),
) -> ApiResponse[SavedContent]:
    saved = await contents.save(article, data.content, data.continues)
    return ApiResponse(success=True, data=saved)


@router.get("/{article_id}/validations")
async def get_article_validations(
    article_id: int,
    service: PipelineService = Depends(get_pipeline_service),
) -> ApiResponse[ValidationReport | None]:
    """가장 최근 검증 결과. 검증한 적이 없으면 data 가 null 이다."""
    return ApiResponse(success=True, data=await service.get_article_report(article_id))


@router.get("/{article_id}/images")
async def list_article_images(
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[list[str]]:
    return ApiResponse(success=True, data=fm.list_images(article.slug))


@router.get("/{article_id}/images/{filename}")
async def get_article_image(
    filename: str,
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
) -> FileResponse:
    image_path = fm.image_path(article.slug, filename)
    if image_path is None:
        raise NotFoundError("그림을 찾을 수 없습니다")
    return FileResponse(image_path, headers=IMAGE_HEADERS)


@router.get("/{article_id}/versions")
async def list_versions(
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[list[ArticleVersion]]:
    versions = [ArticleVersion(**version) for version in fm.list_versions(article.slug)]
    return ApiResponse(success=True, data=versions)


@router.get("/{article_id}/versions/{version_id}")
async def get_version_content(
    version_id: str,
    article: Article = Depends(get_article_or_404),
    fm: FileManager = Depends(get_file_manager),
) -> PlainTextResponse:
    content = fm.get_version_content(article.slug, version_id)
    if content is None:
        raise NotFoundError(VERSION_NOT_FOUND)
    return _markdown(content)


@router.post("/{article_id}/versions/{version_id}/restore")
async def restore_version(
    version_id: str,
    article: Article = Depends(get_article_or_404),
    contents: ContentService = Depends(get_content_service),
) -> ApiResponse[RestoredContent]:
    word_count = await contents.restore(article, version_id)
    if word_count is None:
        raise NotFoundError(VERSION_NOT_FOUND)
    return ApiResponse(success=True, data=RestoredContent(word_count=word_count))


def _article(article: Article) -> ApiResponse[ArticleResponse]:
    return ApiResponse(success=True, data=ArticleResponse.model_validate(article))


def _markdown(content: str) -> PlainTextResponse:
    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")
