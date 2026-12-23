from typing import Annotated

from fastapi import APIRouter, Depends

from app.dependencies import get_webhook_service
from app.schemas.common import ApiResponse
from app.schemas.webhook import WebhookCreate, WebhookResponse
from app.services.webhook_service import WebhookService

router = APIRouter()

Service = Annotated[WebhookService, Depends(get_webhook_service)]


@router.get("")
async def list_webhooks(service: Service) -> ApiResponse[list[WebhookResponse]]:
    hooks = await service.list_all()
    return ApiResponse(success=True, data=[WebhookResponse.model_validate(h) for h in hooks])


@router.post("")
async def create_webhook(data: WebhookCreate, service: Service) -> ApiResponse[WebhookResponse]:
    hook = await service.register(data)
    return ApiResponse(success=True, data=WebhookResponse.model_validate(hook))


@router.delete("/{hook_id}")
async def delete_webhook(hook_id: int, service: Service) -> ApiResponse[dict[str, str]]:
    hook = await service.remove(hook_id)
    return ApiResponse(success=True, data={"removed": hook.name})


@router.patch("/{hook_id}/toggle")
async def toggle_webhook(hook_id: int, service: Service) -> ApiResponse[WebhookResponse]:
    hook = await service.toggle(hook_id)
    return ApiResponse(success=True, data=WebhookResponse.model_validate(hook))
