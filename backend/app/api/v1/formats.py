from fastapi import APIRouter

from app.formats import get_format_registry
from app.formats.schema import FormatSpec, FormatSuggestion, FormatSummary
from app.schemas.common import ApiResponse

router = APIRouter()


@router.get("")
async def list_formats() -> ApiResponse[list[FormatSummary]]:
    return ApiResponse(success=True, data=get_format_registry().list_summaries())


@router.get("/suggest")
async def suggest_format(topic: str) -> ApiResponse[list[FormatSuggestion]]:
    return ApiResponse(success=True, data=get_format_registry().suggest(topic))


@router.get("/{format_id}")
async def get_format(format_id: str) -> ApiResponse[FormatSpec]:
    return ApiResponse(success=True, data=get_format_registry().require(format_id))
