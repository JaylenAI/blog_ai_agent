from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.base import BaseRepository
from app.models.webhook import Webhook, WebhookEvent


class WebhookRepository(BaseRepository[Webhook]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Webhook)

    async def find_in_order(self) -> list[Webhook]:
        result = await self._session.execute(select(Webhook).order_by(Webhook.id))
        return list(result.scalars().all())

    async def find_listening(self, event: WebhookEvent) -> list[Webhook]:
        result = await self._session.execute(select(Webhook).where(Webhook.active))
        return [hook for hook in result.scalars().all() if event in hook.events]
