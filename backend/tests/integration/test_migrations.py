import sqlite3
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine

import app.models  # noqa: F401
from app.config import settings
from app.db import migrate
from app.db.migrate import alembic_config, is_compared, upgrade_database
from app.models.base import Base

OLD_REVISIONS = [
    "cf295f11de6e",
    "512f6dbb53f5",
    "b0f36a26b832",
    "a4c9d27e1f36",
    "b7e1f04a92cd",
    "e5a2c8d1f047",
    "f1b7d3e9a264",
]
ARTICLE = (
    "INSERT INTO articles (slug, title, topic, category, status, content_path, word_count,"
    " image_count) VALUES ('rag', '글', '주제', '', 'DRAFT', '', 0, 0)"
)


@pytest.fixture
def db(tmp_path: Path) -> Path:
    return tmp_path / "data" / "blog.db"


def _url(path: Path) -> str:
    return f"sqlite+aiosqlite:///{path}"


def _run(path: Path, sql: str) -> list[tuple]:
    connection = sqlite3.connect(path)
    with connection:
        rows = connection.execute(sql).fetchall()
    connection.close()
    return rows


def _build_at(path: Path, revision: str) -> None:
    """그 리비전까지만 올린 DB 에 글 한 편을 넣는다."""
    path.parent.mkdir(parents=True)
    engine = create_engine(f"sqlite:///{path}")
    with engine.begin() as connection:
        config = alembic_config(_url(path))
        config.attributes["connection"] = connection
        command.upgrade(config, revision)
    engine.dispose()
    _run(path, ARTICLE)


def _differences(path: Path) -> list:
    engine = create_engine(f"sqlite:///{path}")
    with engine.connect() as connection:
        context = MigrationContext.configure(connection, opts={"include_name": is_compared})
        found = compare_metadata(context, Base.metadata)
    engine.dispose()
    return found


async def test_new_database_matches_the_models(db: Path) -> None:
    await upgrade_database(_url(db))
    assert _differences(db) == []
    assert not (db.parent / "backups").exists()


@pytest.mark.parametrize(
    ("revision", "recorded"),
    # 리비전을 적지 않던 시절의 DB 는 b0f36a26b832 까지만 있다.
    [(revision, True) for revision in OLD_REVISIONS]
    + [(revision, False) for revision in OLD_REVISIONS[:3]],
)
async def test_old_database_is_upgraded_with_its_rows(
    db: Path, revision: str, recorded: bool
) -> None:
    _build_at(db, revision)
    if not recorded:
        _run(db, "DROP TABLE alembic_version")

    await upgrade_database(_url(db))

    assert _differences(db) == []
    assert _run(db, "SELECT slug, format_id, tags FROM articles") == [("rag", "concept", "[]")]
    assert len(list((db.parent / "backups").glob("*.db"))) == 1


async def test_database_made_by_create_all_is_upgraded(db: Path) -> None:
    _build_at(db, "b0f36a26b832")
    _run(db, "ALTER TABLE articles ADD COLUMN format_id VARCHAR(50) NOT NULL DEFAULT 'review'")
    _run(db, "DROP TABLE alembic_version")

    await upgrade_database(_url(db))
    await upgrade_database(_url(db))

    assert _differences(db) == []
    assert _run(db, "SELECT format_id FROM articles") == [("review",)]


async def test_runs_left_by_the_old_server_become_resumable(db: Path) -> None:
    _build_at(db, "a4c9d27e1f36")
    left = [("RUNNING", "GENERATOR"), ("PAUSED", "VALIDATOR"), ("PAUSED", "GATE_TWO")]
    for status, stage in left:
        _run(
            db,
            "INSERT INTO pipeline_runs (article_id, current_stage, status, error_message,"
            f" retry_count, auto_gate_one, format_selected, stage_durations)"
            f" VALUES (1, '{stage}', '{status}', '', 0, 0, 0, '{{}}')",
        )

    await upgrade_database(_url(db))

    after = _run(db, "SELECT status FROM pipeline_runs ORDER BY id")
    assert after == [("INTERRUPTED",), ("INTERRUPTED",), ("PAUSED",)]


@pytest.mark.parametrize(
    ("runs", "expected"),
    [
        ([], "DRAFT"),
        ([("COMPLETED", "PUBLISHER", "ARTICLE")], "READY"),
        ([("COMPLETED", "PUBLISHER", "ARTICLE"), ("FAILED", "ROUTER", "ARTICLE")], "FAILED"),
        ([("PAUSED", "GATE_ONE", "ARTICLE")], "GATE_ONE"),
        ([("PAUSED", "GATE_TWO", "ARTICLE")], "REVIEW"),
        ([("CANCELLED", "GATE_TWO", "ARTICLE")], "DRAFT"),
        ([("CANCELLED", "ROUTER", "ARTICLE"), ("COMPLETED", "VALIDATOR", "VALIDATION")], "DRAFT"),
    ],
)
async def test_article_status_is_taken_from_the_last_run(
    db: Path, runs: list[tuple[str, str, str]], expected: str
) -> None:
    _build_at(db, "e5a2c8d1f047")
    for status, stage, kind in runs:
        _run(
            db,
            "INSERT INTO pipeline_runs (article_id, kind, current_stage, status, error_message,"
            " retry_count, auto_gate_one, format_selected, stage_durations)"
            f" VALUES (1, '{kind}', '{stage}', '{status}', '', 0, 0, 0, '{{}}')",
        )
    await upgrade_database(_url(db))
    assert _run(db, "SELECT status FROM articles") == [(expected,)]


async def test_scores_saved_as_percentages_are_fixed(db: Path) -> None:
    _build_at(db, "f1b7d3e9a264")
    _run(
        db,
        "INSERT INTO pipeline_runs (article_id, kind, current_stage, status, error_message,"
        " retry_count, auto_gate_one, format_selected, stage_durations)"
        " VALUES (1, 'ARTICLE', 'GATE_TWO', 'PAUSED', '', 0, 0, 0, '{}')",
    )
    for score in (95, 0.4, 1, 250):
        _run(
            db,
            "INSERT INTO validations (pipeline_run_id, category, item, passed, score, message)"
            f" VALUES (1, 'STYLE', '항목', 1, {score}, '')",
        )
    await upgrade_database(_url(db))
    assert _run(db, "SELECT score FROM validations ORDER BY id") == [(0.95,), (0.4,), (1,), (1,)]


async def test_failed_upgrade_restores_the_previous_database(
    db: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _build_at(db, "512f6dbb53f5")

    def break_halfway(connection, _url: str) -> None:  # noqa: ANN001
        connection.exec_driver_sql("DROP TABLE validations")
        connection.commit()
        raise RuntimeError("디스크 부족")

    monkeypatch.setattr(migrate, "_upgrade", break_halfway)
    with pytest.raises(RuntimeError, match="디스크 부족"):
        await upgrade_database(_url(db))

    assert _run(db, "SELECT slug FROM articles") == [("rag",)]
    assert _run(db, "SELECT count(*) FROM validations") == [(0,)]


async def test_only_recent_backups_are_kept(db: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_backups", 2)
    _build_at(db, "cf295f11de6e")
    copies = []
    for number in range(4):
        copies.append(migrate._back_up(db, f"rev{number}"))
    assert [copy.exists() for copy in copies] == [False, False, True, True]
