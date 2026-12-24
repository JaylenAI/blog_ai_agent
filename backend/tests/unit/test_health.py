from collections.abc import Callable, Iterator
from pathlib import Path

import httpx
import pytest
from httpx import AsyncClient

from app.config import settings
from app.schemas.settings import ObsidianSettings, ProfileSettings
from app.services import health_service
from app.services.user_settings import UserSettings

Script = Callable[[str], Path]


@pytest.fixture(autouse=True)
def forget_versions() -> Iterator[None]:
    health_service._versions.clear()
    yield
    health_service._versions.clear()


@pytest.fixture
def script(tmp_path: Path) -> Script:
    def write(body: str) -> Path:
        path = tmp_path / "cli.sh"
        path.write_text(f"#!/bin/sh\n{body}\n", encoding="utf-8")
        path.chmod(0o755)
        return path

    return write


async def _checks(client: AsyncClient) -> tuple[str, dict]:
    data = (await client.get("/api/v1/health/detailed")).json()["data"]
    return data["status"], data["checks"]


async def test_health_check(client: AsyncClient) -> None:
    body = (await client.get("/api/v1/health")).json()
    assert body["success"] is True
    assert body["data"]["status"] == "healthy"
    assert {"version", "timestamp"} <= set(body["data"])


async def test_version_is_asked_only_once(
    client: AsyncClient, script: Script, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls = tmp_path / "calls"
    cli = script(f'echo "$1" >> "{calls}"; echo "1.2.3 (Claude Code)"')
    monkeypatch.setattr(settings, "claude_code_path", str(cli))
    for _ in range(2):
        status, checks = await _checks(client)
        assert status == "healthy"
        assert checks["claude_cli"]["version"] == "1.2.3 (Claude Code)"
    assert calls.read_text().count("--version") == 1


@pytest.mark.parametrize(
    ("answer", "status"),
    [('{"loggedIn": true}', "ok"), ('{"loggedIn": false}', "error"), ("모르는 명령", "ok")],
)
async def test_login_is_checked(
    client: AsyncClient, script: Script, monkeypatch: pytest.MonkeyPatch, answer: str, status: str
) -> None:
    cli = script(f"""[ "$1" = auth ] && echo '{answer}' || echo '1.2.3 (Claude Code)'""")
    monkeypatch.setattr(settings, "claude_code_path", str(cli))
    _, checks = await _checks(client)
    assert checks["claude_cli"]["status"] == status
    assert ("claude auth login" in checks["claude_cli"]["message"]) == (status == "error")


async def test_missing_cli_means_degraded(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "claude_code_path", "/no/such/claude")
    monkeypatch.setattr(settings, "mermaid_cli_path", "/no/such/mmdc")
    status, checks = await _checks(client)
    assert status == "degraded"
    assert checks["claude_cli"]["status"] == "error"
    assert checks["mermaid_cli"]["status"] == "warning"
    assert checks["browser"]["status"] == "warning"


async def test_mermaid_cli_that_does_not_run_is_a_warning(
    client: AsyncClient, script: Script, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "mermaid_cli_path", str(script("exit 1")))
    _, checks = await _checks(client)
    assert checks["mermaid_cli"]["status"] == "warning"
    assert "실행되지 않아" in checks["mermaid_cli"]["message"]


async def test_cli_that_never_answers_is_stopped(
    client: AsyncClient, script: Script, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "claude_code_path", str(script("sleep 30")))
    monkeypatch.setattr(settings, "health_timeout", 1)
    _, checks = await _checks(client)
    assert checks["claude_cli"]["status"] == "error"
    assert "1초 안에" in checks["claude_cli"]["message"]


@pytest.mark.parametrize(
    ("answer", "status"),
    [(httpx.Response(200), "ok"), (httpx.Response(503), "warning"), (None, "error")],
)
async def test_blog_address(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
    answer: httpx.Response | None,
    status: str,
) -> None:
    def reply(request: httpx.Request) -> httpx.Response:
        if answer is None:
            raise httpx.ConnectError("Connection refused")
        return answer

    monkeypatch.setattr(
        health_service.httpx,
        "AsyncClient",
        lambda **_: AsyncClient(transport=httpx.MockTransport(reply)),
    )
    url = "https://test.tistory.com"
    UserSettings().save(ProfileSettings(author="글쓴이", blog_name="블로그", blog_url=url))
    _, checks = await _checks(client)
    assert (checks["tistory"]["status"], checks["tistory"]["target"]) == (status, url)


async def test_what_is_not_set_is_not_an_error(client: AsyncClient) -> None:
    UserSettings().save(ProfileSettings(author="글쓴이", blog_name="블로그", blog_url=""))
    UserSettings().save(ObsidianSettings(vault_path=""))
    _, checks = await _checks(client)
    assert checks["tistory"]["status"] == "disabled"
    assert checks["obsidian_vault"]["status"] == "disabled"
