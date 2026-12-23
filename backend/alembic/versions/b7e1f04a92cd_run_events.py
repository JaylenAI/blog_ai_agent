"""실행 이벤트를 저장하고 멈춘 실행을 구분한다

Revision ID: b7e1f04a92cd
Revises: a4c9d27e1f36
Create Date: 2026-12-23 21:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e1f04a92cd"
down_revision: str | Sequence[str] | None = "a4c9d27e1f36"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BUSY_INDEX = "uq_pipeline_runs_busy_article"
OLD_STATUSES = ("PENDING", "RUNNING", "PAUSED", "COMPLETED", "FAILED", "CANCELLED")
NEW_STATUSES = (*OLD_STATUSES, "INTERRUPTED")


def upgrade() -> None:
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.alter_column(
            "status",
            existing_type=sa.Enum(*OLD_STATUSES, name="pipelinestatus"),
            type_=sa.Enum(*NEW_STATUSES, name="pipelinestatus"),
            existing_nullable=False,
        )
        batch_op.add_column(
            sa.Column(
                "kind",
                sa.Enum("ARTICLE", "VALIDATION", name="runkind"),
                nullable=False,
                server_default="ARTICLE",
            )
        )
        batch_op.add_column(sa.Column("feedback", sa.Text(), nullable=False, server_default=""))
    # 예전 서버는 꺼질 때 멈춘 실행을 검수 대기와 같은 PAUSED 로 적었다.
    op.execute(
        "UPDATE pipeline_runs SET status = 'INTERRUPTED'"
        " WHERE status IN ('PENDING', 'RUNNING')"
        " OR (status = 'PAUSED' AND current_stage NOT IN ('GATE_ONE', 'GATE_TWO'))"
    )
    op.create_index(
        BUSY_INDEX,
        "pipeline_runs",
        ["article_id"],
        unique=True,
        sqlite_where=sa.text("status IN ('PENDING', 'RUNNING')"),
    )
    op.create_table(
        "pipeline_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "run_id",
            sa.Integer(),
            sa.ForeignKey("pipeline_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.String(40), nullable=False),
        sa.Column("stage", sa.String(40), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_pipeline_events_run_id_id", "pipeline_events", ["run_id", "id"])


def downgrade() -> None:
    op.drop_table("pipeline_events")
    op.drop_index(BUSY_INDEX, table_name="pipeline_runs")
    op.execute("UPDATE pipeline_runs SET status = 'FAILED' WHERE status = 'INTERRUPTED'")
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.drop_column("feedback")
        batch_op.drop_column("kind")
        batch_op.alter_column(
            "status",
            existing_type=sa.Enum(*NEW_STATUSES, name="pipelinestatus"),
            type_=sa.Enum(*OLD_STATUSES, name="pipelinestatus"),
            existing_nullable=False,
        )
