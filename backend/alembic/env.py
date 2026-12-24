import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import Connection, pool
from sqlalchemy.ext.asyncio import create_async_engine

import app.models  # noqa: F401  모든 모델을 메타데이터에 올린다
from app.config import settings
from app.db.migrate import is_compared
from app.models.base import Base

config = context.config
database_url = config.attributes.get("database_url") or settings.database_url
shared_connection: Connection | None = config.attributes.get("connection")

# 앱이 부를 때는 앱의 로그 설정을 건드리지 않는다.
if config.config_file_name is not None and shared_connection is None:
    fileConfig(config.config_file_name)


def run_migrations_offline() -> None:
    context.configure(
        url=database_url,
        target_metadata=Base.metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,
        include_name=is_compared,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_with(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        render_as_batch=True,
        include_name=is_compared,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_with_own_connection() -> None:
    engine = create_async_engine(database_url, poolclass=pool.NullPool)
    async with engine.connect() as connection:
        await connection.run_sync(run_with)
    await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
elif shared_connection is not None:
    run_with(shared_connection)
else:
    asyncio.run(run_with_own_connection())
