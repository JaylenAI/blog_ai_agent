"""제목과 본문 검색 색인을 만든다

색인 내용은 앱이 켜질 때 글 폴더를 읽어 채운다.

Revision ID: e5a2c8d1f047
Revises: b7e1f04a92cd
Create Date: 2026-12-23 23:00:00

"""

import sqlite3
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e5a2c8d1f047"
down_revision: str | Sequence[str] | None = "b7e1f04a92cd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MIN_SQLITE = (3, 43, 0)


def upgrade() -> None:
    if sqlite3.sqlite_version_info < MIN_SQLITE:
        needed = ".".join(map(str, MIN_SQLITE))
        raise RuntimeError(
            f"검색 색인에는 SQLite {needed} 이상이 필요합니다 (지금 {sqlite3.sqlite_version}). "
            "`uv python install 3.13` 으로 받은 Python 을 쓰면 함께 해결됩니다"
        )
    op.create_table(
        "article_search_state",
        sa.Column(
            "article_id",
            sa.Integer(),
            sa.ForeignKey("articles.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("signature", sa.String(120), nullable=False),
    )
    op.execute(
        "CREATE VIRTUAL TABLE article_search USING fts5("
        "words, content='', contentless_delete=1,"
        " tokenize=\"unicode61 remove_diacritics 0 tokenchars '+#'\")"
    )


def downgrade() -> None:
    op.execute("DROP TABLE article_search")
    op.drop_table("article_search_state")
