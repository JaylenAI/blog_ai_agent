"""글의 상태를 마지막 실행에 맞춘다

지금까지는 글을 끝까지 만들어도 상태가 초안에 머물렀다. 초안으로 남은 글만 고치고,
사람이 직접 고른 상태는 그대로 둔다.

Revision ID: f1b7d3e9a264
Revises: e5a2c8d1f047
Create Date: 2026-12-23 20:00:00

"""

from collections.abc import Sequence

from alembic import op

revision: str = "f1b7d3e9a264"
down_revision: str | Sequence[str] | None = "e5a2c8d1f047"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE articles SET status = settled.article_status
        FROM (
            SELECT run.article_id, CASE
                WHEN run.status = 'COMPLETED' THEN 'READY'
                WHEN run.status = 'FAILED' THEN 'FAILED'
                WHEN run.status = 'PAUSED' AND run.current_stage = 'GATE_ONE' THEN 'GATE_ONE'
                WHEN run.status = 'PAUSED' THEN 'REVIEW'
                ELSE 'DRAFT'
            END AS article_status
            FROM pipeline_runs AS run
            WHERE run.id = (
                SELECT max(latest.id) FROM pipeline_runs AS latest
                WHERE latest.article_id = run.article_id AND latest.kind = 'ARTICLE'
            )
        ) AS settled
        WHERE settled.article_id = articles.id AND articles.status = 'DRAFT'
        """
    )


def downgrade() -> None:
    op.execute("UPDATE articles SET status = 'DRAFT' WHERE status = 'READY'")
