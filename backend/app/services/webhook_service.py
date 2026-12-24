from app.config import settings
from app.db.repositories.webhook_repo import WebhookRepository
from app.exceptions import NotFoundError
from app.models.webhook import Webhook, WebhookEvent
from app.schemas.webhook import WebhookCreate
from app.services.webhook_delivery import WebhookTarget, send_later
from app.utils.network import ensure_public_address


class WebhookService:
    def __init__(self, repo: WebhookRepository) -> None:
        self._repo = repo

    async def list_all(self) -> list[Webhook]:
        return await self._repo.find_in_order()

    async def register(self, data: WebhookCreate) -> Webhook:
        url = str(data.url)
        if not settings.webhook_allow_private:
            await ensure_public_address(url)
        hook = await self._repo.create(
            Webhook(url=url, events=list(data.events), name=data.name, active=data.active)
        )
        hook.name = hook.name or f"webhook-{hook.id}"
        return await self._repo.update(hook)

    async def remove(self, hook_id: int) -> Webhook:
        hook = await self._get(hook_id)
        await self._repo.delete(hook)
        return hook

    async def toggle(self, hook_id: int) -> Webhook:
        hook = await self._get(hook_id)
        hook.active = not hook.active
        return await self._repo.update(hook)

    async def announce(self, event: WebhookEvent, payload: dict[str, object]) -> None:
        """받을 곳을 고르고 전송은 뒤로 넘긴다. 받는 쪽이 느려도 글 작업은 기다리지 않는다."""
        for hook in await self._repo.find_listening(event):
            send_later(WebhookTarget(hook.name, hook.url), event, payload)

    async def _get(self, hook_id: int) -> Webhook:
        hook = await self._repo.find_by_id(hook_id)
        if hook is None:
            raise NotFoundError("웹훅을 찾을 수 없습니다")
        return hook
