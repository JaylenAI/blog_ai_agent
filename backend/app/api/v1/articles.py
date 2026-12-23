import mimetypes

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse, Response

from app.dependencies import get_article_service, get_file_manager, get_pipeline_service
from app.formats import get_format_registry
from app.schemas.article import (
    ArticleCreate,
    ArticleListResponse,
    ArticleResponse,
    ArticleUpdate,
)
from app.schemas.common import ApiResponse
from app.schemas.publish import PublishKit, PublishKitDiagram, PublishKitImage, ReferenceItem
from app.schemas.validation import ValidationReport
from app.services.article_service import ArticleService
from app.services.pipeline_service import PipelineService
from app.utils.file_manager import FileManager

router = APIRouter()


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
    page: int = 1,
    limit: int = 20,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[ArticleListResponse]:
    offset = (page - 1) * limit
    articles, total = await service.list_all(offset=offset, limit=limit)
    return ApiResponse(
        success=True,
        data=ArticleListResponse(
            items=[ArticleResponse.model_validate(a) for a in articles],
            total=total,
            page=page,
            limit=limit,
        ),
    )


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


@router.get("/{article_id}/content")
async def get_article_content(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> PlainTextResponse:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    content = fm.read_text(article.slug, "final.md")
    if content is None:
        raise HTTPException(status_code=404, detail="Content not generated yet")
    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")


@router.put("/{article_id}/content")
async def update_article_content(
    article_id: int,
    body: dict,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[dict]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    content = body.get("content", "")
    if not content:
        raise HTTPException(status_code=400, detail="Content is required")
    fm.backup_content(article.slug)
    fm.write_text(article.slug, "final.md", content)
    word_count = len(content.replace(" ", "").replace("\n", ""))
    article.word_count = word_count
    await service.update(article_id, ArticleUpdate(word_count=word_count))
    return ApiResponse(success=True, data={"word_count": word_count})


@router.get("/{article_id}/html")
async def get_article_html(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[str]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    html = fm.read_text(article.slug, "tistory.html")
    if html is None:
        raise HTTPException(status_code=404, detail="HTML not generated yet")
    return ApiResponse(success=True, data=html)



@router.get("/{article_id}/references")
async def get_article_references(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[list[ReferenceItem]]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    refs_data = fm.read_json(article.slug, "references.json")
    if not isinstance(refs_data, list):
        return ApiResponse(success=True, data=[])
    references = [
        ReferenceItem(
            url=r.get("url", ""),
            title=r.get("title", ""),
            summary=r.get("summary", ""),
            relevance_score=float(r.get("relevance_score", 0)),
            source_type=r.get("source_type", ""),
        )
        for r in refs_data
        if isinstance(r, dict) and r.get("url")
    ]
    return ApiResponse(success=True, data=references)


@router.get("/{article_id}/validations")
async def get_article_validations(
    article_id: int,
    service: PipelineService = Depends(get_pipeline_service),
) -> ApiResponse[ValidationReport | None]:
    """가장 최근 검증 결과. 검증한 적이 없으면 data 가 null 이다."""
    rows = await service.get_article_validations(article_id)
    return ApiResponse(
        success=True, data=ValidationReport.from_rows(rows) if rows else None
    )


@router.get("/{article_id}/publish-kit")
async def get_publish_kit(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[PublishKit]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")

    meta = fm.read_json(article.slug, "meta.json")
    tags: list[str] = []
    if isinstance(meta, dict):
        tags = meta.get("seo_keywords", [])

    markdown = fm.read_text(article.slug, "final.md")
    html = fm.read_text(article.slug, "tistory.html")

    images = [
        PublishKitImage(
            name=name,
            url=f"/api/v1/articles/{article_id}/images/{name}",
        )
        for name in fm.list_images(article.slug)
    ]

    diagrams: list[PublishKitDiagram] = []
    for name in fm.list_diagrams(article.slug):
        content = fm.read_text(article.slug, f"diagrams/{name}")
        if content:
            diagrams.append(PublishKitDiagram(name=name, content=content))

    refs_data = fm.read_json(article.slug, "references.json")
    references: list[ReferenceItem] = []
    if isinstance(refs_data, list):
        references = [
            ReferenceItem(
                url=r.get("url", ""),
                title=r.get("title", ""),
                summary=r.get("summary", ""),
                relevance_score=float(r.get("relevance_score", 0)),
                source_type=r.get("source_type", ""),
            )
            for r in refs_data
            if isinstance(r, dict) and r.get("url")
        ]

    word_count = len(markdown.replace(" ", "").replace("\n", "")) if markdown else 0

    thumbnail_url: str | None = None
    if article.thumbnail_path:
        thumbnail_url = f"/api/v1/articles/{article_id}/images/thumbnail.png"

    return ApiResponse(
        success=True,
        data=PublishKit(
            title=article.title or article.topic,
            category=article.category or (
                meta.get("category", "") if isinstance(meta, dict) else ""
            ),
            tags=tags,
            markdown=markdown,
            html=html,
            images=images,
            diagrams=diagrams,
            references=references,
            thumbnail_url=thumbnail_url,
            word_count=word_count,
            status=article.status.value,
        ),
    )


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
) -> Response:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")

    safe_name = filename.replace("..", "").replace("/", "").replace("\\", "")
    image_path = fm.images_dir(article.slug) / safe_name
    if not image_path.exists() or not image_path.is_file():
        raise HTTPException(status_code=404, detail="Image not found")

    content_type = mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    return Response(
        content=image_path.read_bytes(),
        media_type=content_type,
        headers={"Cache-Control": "public, max-age=3600"},
    )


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
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[dict]:
    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    restored = fm.restore_version(article.slug, version_id)
    if not restored:
        raise HTTPException(status_code=404, detail="Version not found")
    content = fm.read_text(article.slug, "final.md")
    word_count = len(content.replace(" ", "").replace("\n", "")) if content else 0
    await service.update(article_id, ArticleUpdate(word_count=word_count))
    return ApiResponse(success=True, data={"restored": True, "word_count": word_count})


@router.post("/{article_id}/save-obsidian")
async def save_to_obsidian(
    article_id: int,
    service: ArticleService = Depends(get_article_service),
    fm: FileManager = Depends(get_file_manager),
) -> ApiResponse[dict]:
    from app.config import settings
    from app.services.obsidian_service import ObsidianService

    article = await service.get_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")

    obsidian = ObsidianService(fm, settings.obsidian_vault_path)
    result = obsidian.save_article(article.slug)
    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error", "저장 실패"))
    return ApiResponse(success=True, data=result)
