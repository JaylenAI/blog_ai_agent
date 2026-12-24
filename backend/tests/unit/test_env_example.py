import re
from pathlib import Path

import pytest

from app.config import Settings

EXAMPLE = Path(__file__).parents[2] / ".env.example"
# 저장소의 위치에 따라 달라져 예시에 적을 수 없다.
DEPENDS_ON_LOCATION = {"style_guide_path"}


def test_env_example_lists_every_setting_with_its_default(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)
    entries = re.findall(r"^#([A-Z_]+=.*)$", EXAMPLE.read_text(encoding="utf-8"), re.MULTILINE)
    names = {entry.split("=")[0].lower() for entry in entries}
    assert names == set(Settings.model_fields)

    env = tmp_path / ".env"
    env.write_text("\n".join(entries), encoding="utf-8")
    written = Settings(_env_file=env).model_dump(exclude=DEPENDS_ON_LOCATION)
    assert written == Settings(_env_file=None).model_dump(exclude=DEPENDS_ON_LOCATION)
