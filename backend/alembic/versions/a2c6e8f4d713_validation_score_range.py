"""저장된 검증 점수를 0~1 로 맞춘다

AI 가 95 처럼 백분율로 답한 점수를 그대로 저장하던 때의 값이 화면에 9500% 로 보인다.
지금은 저장하기 전에 맞추므로 이미 있는 값만 한 번 고친다.

Revision ID: a2c6e8f4d713
Revises: f1b7d3e9a264
Create Date: 2026-12-23 21:00:00

"""

from collections.abc import Sequence

from alembic import op

revision: str = "a2c6e8f4d713"
down_revision: str | Sequence[str] | None = "f1b7d3e9a264"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("UPDATE validations SET score = min(score / 100.0, 1.0) WHERE score > 1")
    op.execute("UPDATE validations SET score = 0 WHERE score < 0")


def downgrade() -> None:
    """어느 값이 백분율이었는지 남지 않아 되돌리지 않는다. 앱은 두 값을 똑같이 읽는다."""
