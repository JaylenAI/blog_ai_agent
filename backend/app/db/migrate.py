"""DB 스키마를 최신 리비전으로 올린다. 스키마의 주인은 alembic 리비전 하나다."""

import asyncio
import sqlite3
from datetime import datetime
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, inspect
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app.config import settings
from app.models.article_search import SEARCH_TABLE, ArticleSearchState
from app.utils.logger import get_logger

logger = get_logger(__name__)

_BACKEND_ROOT = Path(__file__).resolve().parents[2]

# 예전에는 앱이 create_all 로 표를 만들어 리비전 기록이 없는 DB 가 있다.
# 어느 리비전의 모양인지는 그 리비전이 처음 넣은 컬럼으로 알아낸다(새것부터).
_LEGACY_FINGERPRINTS = (
    ("b0f36a26b832", "extra_meta"),
    ("512f6dbb53f5", "tags"),
    ("cf295f11de6e", "slug"),
)


def is_compared(name: str | None, kind: str, _parents: object) -> bool:
    """FTS5 가 스스로 만들고 지우는 표는 모델과 견주지 않는다."""
    if kind != "table" or name is None or name == ArticleSearchState.__tablename__:
        return True
    return name != SEARCH_TABLE and not name.startswith(f"{SEARCH_TABLE}_")


async def upgrade_database(url: str | None = None) -> None:
    """남은 리비전을 적용한다. 데이터가 있는 파일 DB 는 먼저 복사해 두고, 실패하면 되돌린다."""
    target = url or settings.database_url
    path = _database_file(target)
    if path:
        path.parent.mkdir(parents=True, exist_ok=True)

    engine = create_async_engine(target, poolclass=NullPool)
    backup: Path | None = None
    try:
        async with engine.connect() as connection:
            current = await connection.run_sync(_current_revision)
        if current == _head():
            return
        if path and current:
            backup = await asyncio.to_thread(_back_up, path, current)
        async with engine.connect() as connection:
            await connection.run_sync(_upgrade, target)
            await connection.commit()
    except Exception:
        await engine.dispose()
        if path and backup:
            await asyncio.to_thread(_copy_database, backup, path)
            logger.error("DB 변경에 실패해 이전 상태로 되돌렸습니다: %s", backup)
        raise
    await engine.dispose()
    logger.info("DB 스키마 %s → %s", current or "없음", _head())


def alembic_config(url: str) -> Config:
    config = Config(str(_BACKEND_ROOT / "alembic.ini"))
    config.attributes["database_url"] = url
    return config


def _head() -> str | None:
    return ScriptDirectory.from_config(alembic_config("")).get_current_head()


def _current_revision(connection: Connection) -> str | None:
    recorded = MigrationContext.configure(connection).get_current_revision()
    if recorded:
        return recorded
    inspector = inspect(connection)
    if not inspector.has_table("articles"):
        return None
    columns = {column["name"] for column in inspector.get_columns("articles")}
    return next(rev for rev, column in _LEGACY_FINGERPRINTS if column in columns)


def _upgrade(connection: Connection, url: str) -> None:
    config = alembic_config(url)
    config.attributes["connection"] = connection
    recorded = MigrationContext.configure(connection).get_current_revision()
    shape = _current_revision(connection)
    if shape and not recorded:
        command.stamp(config, shape)
    command.upgrade(config, "head")


def _database_file(url: str) -> Path | None:
    parsed = make_url(url)
    if not parsed.drivername.startswith("sqlite") or not parsed.database:
        return None
    return None if parsed.database == ":memory:" else Path(parsed.database)


def _back_up(path: Path, revision: str) -> Path:
    folder = path.parent / "backups"
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    copy = folder / f"{path.stem}-{revision}-{stamp}.db"
    _copy_database(path, copy)

    copies = sorted(folder.glob(f"{path.stem}-*.db"), key=lambda file: file.stat().st_mtime)
    for old in copies[: -settings.database_backups]:
        old.unlink()
    logger.info("DB 를 바꾸기 전에 복사했습니다: %s", copy)
    return copy


def _copy_database(source: Path, target: Path) -> None:
    """WAL 에만 있는 내용까지 담도록 파일 복사 대신 SQLite 백업 기능을 쓴다."""
    with sqlite3.connect(source) as reader, sqlite3.connect(target) as writer:
        reader.backup(writer)
    reader.close()
    writer.close()


if __name__ == "__main__":
    asyncio.run(upgrade_database())
