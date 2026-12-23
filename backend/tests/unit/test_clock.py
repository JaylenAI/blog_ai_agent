from datetime import UTC, datetime

import pytest
from sqlalchemy.dialects import sqlite

from app.models.base import UtcDateTime
from app.utils.clock import blog_time, from_blog_time


def test_blog_time_uses_the_blog_timezone() -> None:
    assert blog_time(datetime(2026, 1, 1, 20, tzinfo=UTC)) == "2026-01-02T05:00:00+09:00"


def test_a_time_without_a_zone_is_read_as_blog_time() -> None:
    assert from_blog_time(datetime(2026, 1, 2, 5)) == datetime(2026, 1, 1, 20, tzinfo=UTC)


def test_only_times_with_a_zone_can_be_stored() -> None:
    with pytest.raises(ValueError, match="시간대"):
        UtcDateTime().process_bind_param(datetime(2026, 1, 1), sqlite.dialect())
