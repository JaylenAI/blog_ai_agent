"""실제 앱 · 파일 DB · 가짜 CLI 로 실행을 처음부터 끝까지 돌려 보는 도구."""

import json
import os
from collections.abc import AsyncGenerator, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app import dependencies
from app.claude import process
from app.config import settings
from app.main import create_app
from app.models.base import Base
from app.services.run_manager import RunManager
from app.services.start_limiter import StartLimiter

FAKE_CLI = Path(__file__).parents[1] / "fakes" / "claude_cli.py"
API = "/api/v1"
SECTIONS = 3


class FakeCli:
    """가짜 claude CLI 의 행동을 정하고, 무엇을 몇 번 불렀는지 센다."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder
        self.control = folder / "control.json"
        self.behave()

    def behave(self, *, default: dict | None = None, **stages: dict) -> None:
        options = {
            "default": {"delay": 0, "prompts": True, **(default or {})},
            "stages": {**stages, "outliner": {"sections": SECTIONS, **stages.get("outliner", {})}},
        }
        self.control.write_text(json.dumps(options), encoding="utf-8")

    def calls(self, stage: str) -> int:
        log = self._folder / "fake_claude.log"
        if not log.exists():
            return 0
        lines = [line.split() for line in log.read_text(encoding="utf-8").splitlines()]
        return sum(1 for line in lines if line[2] == stage and line[-1] == "start")

    def running(self) -> list[int]:
        """시작했지만 끝나지 않았고 아직 살아 있는 CLI."""
        log = self._folder / "fake_claude.log"
        pids = {int(line.split()[1]) for line in log.read_text(encoding="utf-8").splitlines()}
        return [pid for pid in pids if _alive(pid)]

    def prompts(self, stage: str) -> list[str]:
        files = sorted((self._folder / "prompts").glob(f"{stage}-*.txt"))
        return [file.read_text(encoding="utf-8") for file in files]


def _alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


@dataclass(frozen=True)
class RunningApp:
    client: AsyncClient
    api: FastAPI
    runs: RunManager
    sessions: async_sessionmaker[AsyncSession]

    def limit_starts(self, limiter: StartLimiter) -> None:
        self.api.state.start_limiter = limiter

    async def article(self, topic: str = "주제") -> int:
        response = await self.client.post(f"{API}/articles", json={"topic": topic})
        return int(response.json()["data"]["id"])

    async def start(self, article_id: int, **options: object) -> dict[str, Any]:
        """검수를 기다리거나 끝날 때까지 돌린 결과."""
        response = await self.client.post(
            f"{API}/pipeline/start", json={"article_id": article_id, **options}
        )
        return dict(response.json())

    async def approve(self, run_id: int) -> dict[str, Any]:
        return dict((await self.client.post(f"{API}/pipeline/runs/{run_id}/approve")).json())

    async def resume(self, run_id: int) -> list[dict[str, Any]]:
        response = await self.client.post(f"{API}/pipeline/runs/{run_id}/retry/stream")
        return events_of(response.text)

    async def get(self, path: str) -> Any:
        return (await self.client.get(f"{API}{path}")).json()["data"]

    async def run(self, run_id: int) -> dict[str, Any]:
        return dict(await self.get(f"/pipeline/runs/{run_id}"))


def events_of(stream: str) -> list[dict[str, Any]]:
    """SSE 본문에서 이벤트만 꺼낸다."""
    lines = stream.splitlines()
    return [json.loads(line.removeprefix("data:")) for line in lines if line.startswith("data:")]


@pytest.fixture
def cli(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[FakeCli]:
    folder = tmp_path / "cli"
    folder.mkdir()
    fake = FakeCli(folder)
    monkeypatch.setenv("FAKE_CLAUDE_CONTROL", str(fake.control))
    monkeypatch.setattr(settings, "claude_code_path", str(FAKE_CLI))
    # 동시에 도는 CLI 수를 세는 자리는 시험마다 이벤트 루프가 달라 새로 만들어야 한다.
    process._slots.cache_clear()
    yield fake
    process._slots.cache_clear()


@pytest.fixture
async def sessions(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[async_sessionmaker[AsyncSession], None]:
    """요청과 실행이 저마다 다른 연결을 쓰는 실제 상황을 만들려고 파일 DB 를 쓴다."""
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{tmp_path / 'blog.db'}", connect_args={"timeout": 30}
    )
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(dependencies, "async_session_factory", factory)
    yield factory
    await engine.dispose()


@pytest.fixture
async def app(
    cli: FakeCli,
    sessions: async_sessionmaker[AsyncSession],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncGenerator[RunningApp, None]:
    monkeypatch.setattr(settings, "sisyphus_dir", str(tmp_path / "sisyphus"))
    monkeypatch.setattr(settings, "obsidian_vault_path", "")
    # 가짜 본문은 늘 기준에 못 미친다. 고쳐 쓰기를 보는 시험만 켠다.
    monkeypatch.setattr(settings, "max_rewrites", 0)
    api = create_app()
    api.state.runs = runs = RunManager(sessions)
    async with AsyncClient(transport=ASGITransport(app=api), base_url="http://test") as client:
        yield RunningApp(client, api, runs, sessions)
    await runs.shutdown()
