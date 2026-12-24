"""실제 프로세스를 띄워 CLI 호출이 끝나고 멈추는 과정을 본다."""

import asyncio
import json
import subprocess
from pathlib import Path

import pytest

from app.claude import process
from app.claude.client import ClaudeClient
from app.claude.errors import ClaudeError, ClaudeTimeoutError, ClaudeUnavailableError
from app.config import settings

FAKE_CLI = Path(__file__).parents[1] / "fakes" / "claude_cli.py"


@pytest.fixture
def control(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    path = tmp_path / "control.json"
    monkeypatch.setenv("FAKE_CLAUDE_CONTROL", str(path))
    process._slots.cache_clear()

    def write(**options: object) -> None:
        path.write_text(json.dumps({"default": options}), encoding="utf-8")

    yield write
    process._slots.cache_clear()


def _client(**options: int) -> ClaudeClient:
    return ClaudeClient(str(FAKE_CLI), **{"max_retries": 0, **options})


def _running(pattern: str) -> int:
    found = subprocess.run(["pgrep", "-fc", pattern], capture_output=True, text=True)
    return int(found.stdout or 0)


async def test_long_prompt_is_delivered(control) -> None:
    control()
    assert (await _client().run("가" * 300_000)).text == "OK"


@pytest.mark.parametrize(
    ("options", "error", "words"),
    [
        ({"mode": "is_error"}, ClaudeUnavailableError, "사용 한도"),
        ({"mode": "is_error", "text": "Not logged in · Please run /login"},
         ClaudeUnavailableError, "claude auth login"),
        ({"mode": "fail", "stderr": "overloaded"}, ClaudeError, "overloaded"),
        ({"mode": "truncated"}, ClaudeError, "이유를 남기지 않고"),
    ],
)
async def test_failure_says_why(control, options: dict, error: type, words: str) -> None:
    control(**options)
    with pytest.raises(error, match=words):
        await _client().run("질문")


async def test_time_limit_stops_children_too(control) -> None:
    control(mode="hang", child=True)
    with pytest.raises(ClaudeTimeoutError):
        await _client(timeout=1).run("질문")
    assert _running("sleep 987") == 0


async def test_cancel_stops_the_process(control) -> None:
    control(mode="hang")
    task = asyncio.create_task(_client().run("질문"))
    await asyncio.sleep(0.5)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert _running(str(FAKE_CLI)) == 0


async def test_processes_never_exceed_the_limit(control, monkeypatch) -> None:
    monkeypatch.setattr(settings, "max_claude_processes", 2)
    control(delay=0.3)
    calls = asyncio.gather(*(_client().run("질문") for _ in range(6)))
    most = 0
    while not calls.done():
        most = max(most, _running(str(FAKE_CLI)))
        await asyncio.sleep(0.02)
    await calls
    assert 1 <= most <= 2
