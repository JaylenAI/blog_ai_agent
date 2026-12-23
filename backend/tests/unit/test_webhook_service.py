from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from app.exceptions import InvalidInputError
from app.models.webhook import Webhook, WebhookEvent
from app.services import webhook_delivery
from app.services.webhook_delivery import WebhookTarget, finish_sending, send_later
from app.services.webhook_service import WebhookService
from app.utils.network import ensure_public_address

TARGET = WebhookTarget("받는 곳", "https://93.184.216.34/hook")


async def test_announce_sends_only_to_listeners() -> None:
    repo = AsyncMock()
    repo.find_listening.return_value = [Webhook(id=1, name="a", url="https://a.com")]
    with patch("app.services.webhook_service.send_later") as send:
        await WebhookService(repo).announce(WebhookEvent.GATE_PENDING, {"run_id": 1})
    send.assert_called_once_with(
        WebhookTarget("a", "https://a.com"), WebhookEvent.GATE_PENDING, {"run_id": 1}
    )


async def test_delivery_posts_event_and_data() -> None:
    client = AsyncMock()
    client.__aenter__.return_value = client
    client.post.return_value = MagicMock(status_code=200)
    with patch.object(webhook_delivery.httpx, "AsyncClient", return_value=client):
        send_later(TARGET, WebhookEvent.PIPELINE_COMPLETE, {"run_id": 1})
        await finish_sending()
    client.post.assert_awaited_once_with(
        TARGET.url, json={"event": "pipeline_complete", "data": {"run_id": 1}}
    )


async def test_delivery_failure_is_only_logged() -> None:
    client = AsyncMock()
    client.__aenter__.return_value = client
    client.post.side_effect = httpx.ConnectError("refused")
    with patch.object(webhook_delivery.httpx, "AsyncClient", return_value=client):
        send_later(TARGET, WebhookEvent.PIPELINE_ERROR, {"run_id": 1})
        await finish_sending()
    client.post.assert_awaited_once()


@pytest.mark.parametrize("host", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "[::1]"])
async def test_private_address_is_refused(host: str) -> None:
    with pytest.raises(InvalidInputError):
        await ensure_public_address(f"http://{host}/hook")
