"""웹훅을 뒤에서 보낸다. 실패는 기록만 하고 글 작업에는 영향을 주지 않는다."""

import asyncio
from dataclasses import dataclass

import httpx

from app.config import settings
from app.exceptions import DomainError
from app.models.webhook import WebhookEvent
from app.utils.logger import get_logger
from app.utils.network import ensure_public_address

logger = get_logger(__name__)

# 끝나기 전에 사라지지 않도록 붙잡아 둔다.
_sending: set[asyncio.Task[None]] = set()


@dataclass(frozen=True)
class WebhookTarget:
    name: str
    url: str


def send_later(target: WebhookTarget, event: WebhookEvent, payload: dict[str, object]) -> None:
    task = asyncio.create_task(_send(target, event, payload))
    _sending.add(task)
    task.add_done_callback(_sending.discard)


async def finish_sending() -> None:
    """서버를 끌 때 보내던 알림을 마저 보낸다."""
    if _sending:
        await asyncio.wait(set(_sending), timeout=settings.webhook_timeout)


async def _send(target: WebhookTarget, event: WebhookEvent, payload: dict[str, object]) -> None:
    try:
        if not settings.webhook_allow_private:
            await ensure_public_address(target.url)
        async with httpx.AsyncClient(timeout=settings.webhook_timeout) as client:
            response = await client.post(target.url, json={"event": event, "data": payload})
        response.raise_for_status()
    except (httpx.HTTPError, DomainError) as e:
        logger.warning("웹훅 전송 실패: %s → %s: %s", event, target.name, e or type(e).__name__)
        return
    logger.info("웹훅 전송 완료: %s → %s (%d)", event, target.name, response.status_code)
