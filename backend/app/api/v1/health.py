from fastapi import APIRouter, Depends

from app.dependencies import get_health_service
from app.schemas.common import ApiResponse
from app.schemas.health import HealthReport
from app.services.health_service import HealthService
from app.utils.clock import utc_now
from app.version import VERSION

router = APIRouter()


@router.get("/health")
async def health_check() -> ApiResponse[dict]:
    """서버가 살아 있는지만 답한다. 컨테이너가 자주 부른다."""
    return ApiResponse(
        success=True,
        data={"status": "healthy", "timestamp": utc_now().isoformat(), "version": VERSION},
    )


@router.get("/health/detailed")
async def health_detailed(
    service: HealthService = Depends(get_health_service),
) -> ApiResponse[HealthReport]:
    return ApiResponse(success=True, data=await service.report())
