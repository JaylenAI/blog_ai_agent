"""0.1 이 저장소 맨 위 data/ 에 두던 파일을 데이터 폴더로 옮긴다."""

import shutil
from pathlib import Path

from app.config import settings
from app.services.user_settings import SETTINGS_FILE
from app.utils.logger import get_logger

logger = get_logger(__name__)

LEGACY_DIR = Path(__file__).resolve().parents[3] / "data"


def adopt_legacy_settings(legacy_dir: Path = LEGACY_DIR) -> None:
    source = legacy_dir / SETTINGS_FILE
    target = settings.data_dir / SETTINGS_FILE
    if not source.is_file() or target.exists() or source.resolve() == target.resolve():
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    logger.info("예전 위치의 설정을 가져왔습니다: %s → %s", source, target)
