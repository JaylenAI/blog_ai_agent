"""글 길이와 실행 옵션 저장

Revision ID: 7e52b8f0c4d1
Revises: 3d1a7c5e9b20
Create Date: 2026-12-23 17:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "7e52b8f0c4d1"
down_revision: str | Sequence[str] | None = "3d1a7c5e9b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("articles") as batch_op:
        batch_op.add_column(
            sa.Column("length", sa.String(20), nullable=False, server_default="standard")
        )
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.add_column(
            sa.Column("auto_gate_one", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column("format_selected", sa.Boolean(), nullable=False, server_default=sa.false())
        )


def downgrade() -> None:
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.drop_column("format_selected")
        batch_op.drop_column("auto_gate_one")
    with op.batch_alter_table("articles") as batch_op:
        batch_op.drop_column("length")
