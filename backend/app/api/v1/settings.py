from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse

from app.dependencies import get_article_service, get_user_settings
from app.schemas.common import ApiResponse
from app.schemas.settings import (
    BatchUpdateRequest,
    BrandPersona,
    GeneralSettings,
    ObsidianSettings,
    ProfileSettings,
)
from app.services.article_service import ArticleService
from app.services.user_settings import UserSettings
from app.utils.logger import set_log_level

router = APIRouter()

STYLE_GUIDE_PATH = Path(__file__).resolve().parents[4] / "docs" / "style-guide" / "blog-style.md"


@router.get("/style-guide", response_class=PlainTextResponse)
async def get_style_guide() -> str:
    if not STYLE_GUIDE_PATH.exists():
        return "스타일 가이드 파일을 찾을 수 없습니다."
    return STYLE_GUIDE_PATH.read_text(encoding="utf-8")


@router.get("/profile")
async def get_profile(
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[ProfileSettings]:
    return ApiResponse(success=True, data=user_settings.profile)


@router.put("/profile")
async def update_profile(
    data: ProfileSettings,
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[ProfileSettings]:
    user_settings.save(data)
    return ApiResponse(success=True, data=data)


@router.get("/obsidian")
async def get_obsidian_settings(
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[ObsidianSettings]:
    return ApiResponse(success=True, data=user_settings.obsidian)


@router.put("/obsidian")
async def update_obsidian_settings(
    data: ObsidianSettings,
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[ObsidianSettings]:
    user_settings.save(data)
    return ApiResponse(success=True, data=data)


@router.get("/general")
async def get_general_settings(
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[GeneralSettings]:
    return ApiResponse(success=True, data=user_settings.general)


@router.put("/general")
async def update_general_settings(
    data: GeneralSettings,
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[GeneralSettings]:
    user_settings.save(data)
    set_log_level(data.log_level)
    return ApiResponse(success=True, data=data)


@router.get("/brand-persona")
async def get_brand_persona(
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[BrandPersona]:
    return ApiResponse(success=True, data=user_settings.get(BrandPersona))


@router.put("/brand-persona")
async def update_brand_persona(
    data: BrandPersona,
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[BrandPersona]:
    user_settings.save(data)
    return ApiResponse(success=True, data=data)


@router.post("/batch-update")
async def batch_update_articles(
    data: BatchUpdateRequest,
    service: ArticleService = Depends(get_article_service),
) -> ApiResponse[dict]:
    updated, not_found = await service.batch_update(data)
    return ApiResponse(success=True, data={"updated": updated, "not_found": not_found})
