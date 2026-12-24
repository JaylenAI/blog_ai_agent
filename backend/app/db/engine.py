from typing import Any

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.config import settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

# 다른 저장이 끝나기를 기다리는 시간.
_BUSY_SECONDS = 30.0


def open_engine(url: str, *, busy_seconds: float = _BUSY_SECONDS) -> AsyncEngine:
    engine = create_async_engine(url, connect_args={"timeout": busy_seconds})
    event.listen(engine.sync_engine, "connect", _set_pragmas)
    event.listen(engine.sync_engine, "invalidate", _undo_before_discard)
    return engine


def _set_pragmas(dbapi_conn: Any, _connection_record: Any) -> None:
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def _undo_before_discard(dbapi_conn: Any, _connection_record: Any, _error: Any) -> None:
    """저장하는 도중에 취소되면 그 연결은 버려진다. 버리기 전에 거래를 되돌린다.

    결과를 다 읽지 않은 문장이 있으면 SQLite 는 닫은 연결을 놓지 않는다.
    그대로 버리면 쓰기 잠금이 남아 서버를 다시 켤 때까지 아무것도 저장하지 못한다.
    """
    try:
        dbapi_conn.rollback()
    except Exception as e:
        logger.warning("버리는 연결의 거래를 되돌리지 못했습니다: %s", e)


engine = open_engine(settings.database_url)
