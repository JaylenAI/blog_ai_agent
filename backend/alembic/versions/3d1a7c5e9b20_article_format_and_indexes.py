"""articles.format_id 와 조회용 색인 추가

Revision ID: 3d1a7c5e9b20
Revises: b0f36a26b832
Create Date: 2026-12-23 17:10:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "3d1a7c5e9b20"
down_revision: str | Sequence[str] | None = "b0f36a26b832"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEXES = (
    ("ix_articles_status", "articles", ["status"]),
    ("ix_articles_created_at", "articles", ["created_at"]),
    ("ix_pipeline_runs_article_id", "pipeline_runs", ["article_id"]),
    ("ix_pipeline_runs_status_started_at", "pipeline_runs", ["status", "started_at"]),
    ("ix_validations_pipeline_run_id", "validations", ["pipeline_run_id"]),
)


def upgrade() -> None:
    # create_all 로 만든 DB 에는 이 컬럼이 이미 있다.
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("articles")}
    if "format_id" not in columns:
        with op.batch_alter_table("articles") as batch_op:
            batch_op.add_column(
                sa.Column("format_id", sa.String(50), nullable=False, server_default="concept")
            )
    for name, table, names in INDEXES:
        op.create_index(name, table, names)


def downgrade() -> None:
    for name, table, _ in reversed(INDEXES):
        op.drop_index(name, table_name=table)
    with op.batch_alter_table("articles") as batch_op:
        batch_op.drop_column("format_id")
