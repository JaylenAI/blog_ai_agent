import json
import os
import tempfile
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError

from app.config import settings
from app.exceptions import InvalidStateError
from app.schemas.settings import (
    BrandPersona,
    GeneralSettings,
    ObsidianSettings,
    ProfileSettings,
)
from app.utils.logger import get_logger

logger = get_logger(__name__)

SettingsT = TypeVar("SettingsT", bound=BaseModel)

SETTINGS_FILE = "user-settings.json"
_SECTIONS: dict[type[BaseModel], str] = {
    ProfileSettings: "profile",
    ObsidianSettings: "obsidian",
    GeneralSettings: "general",
    BrandPersona: "brand_persona",
}


class UserSettings:
    """화면에서 바꾸는 설정. 저장한 값이 환경변수와 기본값보다 우선한다."""

    def __init__(self, path: Path | None = None) -> None:
        self._path = path or settings.data_dir / SETTINGS_FILE

    @property
    def profile(self) -> ProfileSettings:
        return self.get(ProfileSettings)

    @property
    def obsidian(self) -> ObsidianSettings:
        return self.get(ObsidianSettings)

    @property
    def general(self) -> GeneralSettings:
        return self.get(GeneralSettings)

    @property
    def persona(self) -> BrandPersona | None:
        """사용자가 정한 적이 없으면 None. 그때는 스타일 가이드만 따른다."""
        return self.get(BrandPersona) if _SECTIONS[BrandPersona] in self._read() else None

    def get(self, kind: type[SettingsT]) -> SettingsT:
        defaults = _defaults(kind)
        saved = self._read().get(_SECTIONS[kind], {})
        try:
            return kind.model_validate({**defaults, **saved})
        except ValidationError as e:
            invalid = {str(error["loc"][0]) for error in e.errors() if error["loc"]}
            logger.warning(
                "저장된 설정 중 쓸 수 없는 값은 기본값으로 대신합니다: %s.%s",
                _SECTIONS[kind],
                ", ".join(sorted(invalid)),
            )
            usable = {key: value for key, value in saved.items() if key not in invalid}
            return kind.model_validate({**defaults, **usable})

    def save(self, value: BaseModel) -> None:
        data = self._read()
        data[_SECTIONS[type(value)]] = value.model_dump()
        self._write(data)

    def _read(self) -> dict[str, Any]:
        if not self._path.exists():
            return {}
        try:
            data = json.loads(self._path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            raise InvalidStateError(f"설정 파일을 읽지 못했습니다 ({self._path}): {e}") from e
        return _move_blog_url(data) if isinstance(data, dict) else {}

    def _write(self, data: dict[str, Any]) -> None:
        """쓰다가 멈춰도 이전 파일이 남도록 새 파일을 만든 뒤 바꿔 끼운다."""
        self._path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(
            "w", encoding="utf-8", dir=self._path.parent, suffix=".tmp", delete=False
        ) as file:
            json.dump(data, file, ensure_ascii=False, indent=2)
        os.replace(file.name, self._path)


def _defaults(kind: type[BaseModel]) -> dict[str, Any]:
    if kind is ProfileSettings:
        return {
            "author": settings.blog_author,
            "blog_name": settings.blog_name,
            "blog_url": settings.tistory_blog_url,
        }
    if kind is ObsidianSettings:
        return {"vault_path": settings.obsidian_vault_path}
    if kind is GeneralSettings:
        return {
            "stage_timeout": settings.stage_timeout,
            "image_generation_enabled": settings.image_generation_enabled,
            "max_images_per_article": settings.max_images_per_article,
            "max_rewrites": settings.max_rewrites,
            "log_level": settings.log_level.upper(),
        }
    return {}


def _move_blog_url(data: dict[str, Any]) -> dict[str, Any]:
    """0.1 은 블로그 주소를 general 에 저장했다."""
    general = data.get("general")
    if isinstance(general, dict) and (url := general.get("tistory_blog_url")):
        profile = data.get("profile") or {}
        return {**data, "profile": {"blog_url": url, **profile}}
    return data
