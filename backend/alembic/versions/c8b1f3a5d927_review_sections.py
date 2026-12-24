"""걸린 섹션과 고쳐 달라고 한 섹션 저장

Revision ID: c8b1f3a5d927
Revises: a2c6e8f4d713
Create Date: 2026-12-23 23:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c8b1f3a5d927"
down_revision: str | Sequence[str] | None = "a2c6e8f4d713"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COLUMNS = (("validations", "sections"), ("pipeline_runs", "feedback_sections"))


def upgrade() -> None:
    for table, column in _COLUMNS:
        with op.batch_alter_table(table) as batch_op:
            batch_op.add_column(
                sa.Column(column, sa.JSON(), nullable=False, server_default="[]")
            )


def downgrade() -> None:
    for table, column in reversed(_COLUMNS):
        with op.batch_alter_table(table) as batch_op:
            batch_op.drop_column(column)
