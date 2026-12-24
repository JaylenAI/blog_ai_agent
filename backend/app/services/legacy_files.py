"""0.1 이 저장소 맨 위 data/ 에 두던 파일을 지금 자리로 옮긴다."""

import json
import shutil
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.webhook import Webhook, WebhookEvent
from app.services.user_settings import SETTINGS_FILE
from app.utils.logger import get_logger

logger = get_logger(__name__)

LEGACY_DIR = Path(__file__).resolve().parents[3] / "data"
WEBHOOKS_FILE = "webhooks.json"


def adopt_legacy_settings(legacy_dir: Path = LEGACY_DIR) -> None:
    source = legacy_dir / SETTINGS_FILE
    target = settings.data_dir / SETTINGS_FILE
    if not source.is_file() or target.exists() or source.resolve() == target.resolve():
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    logger.info("예전 위치의 설정을 가져왔습니다: %s → %s", source, target)


async def adopt_legacy_webhooks(session: AsyncSession, legacy_dir: Path = LEGACY_DIR) -> None:
    """옮긴 파일은 이름을 바꿔 둔다. 그대로 두면 지운 웹훅이 다음 실행 때 되살아난다."""
    source = legacy_dir / WEBHOOKS_FILE
    if not source.is_file():
        return
    try:
        hooks = [_to_webhook(item) for item in json.loads(source.read_text(encoding="utf-8"))]
    except (ValueError, TypeError, KeyError) as e:
        logger.error("예전 웹훅 파일을 읽지 못해 옮기지 않았습니다: %s (%s)", source, e)
        return
    session.add_all(hooks)
    await session.commit()
    source.rename(source.with_suffix(".json.imported"))
    logger.info("예전 위치의 웹훅 %d개를 가져왔습니다: %s", len(hooks), source)


def _to_webhook(item: dict[str, Any]) -> Webhook:
    known = set(WebhookEvent)
    return Webhook(
        url=item["url"],
        name=item.get("name", ""),
        events=[event for event in item.get("events", []) if event in known],
        active=item.get("active", True),
    )
