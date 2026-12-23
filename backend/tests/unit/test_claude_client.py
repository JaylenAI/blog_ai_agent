from unittest.mock import AsyncMock, patch

import pytest

from app.claude.client import (
    DEFAULT_TIMEOUT,
    MAX_RETRIES,
    RETRY_BASE_DELAY,
    ClaudeClient,
    ClaudeResponse,
)
from app.claude.errors import ClaudeError, ClaudeTimeoutError, ClaudeUnavailableError


def test_default_values() -> None:
    client = ClaudeClient()
    assert client._timeout == DEFAULT_TIMEOUT
    assert client._max_retries == MAX_RETRIES


def test_custom_values() -> None:
    client = ClaudeClient(
        cli_path="/custom/claude",
        timeout=120,
        max_retries=5,
    )
    assert client._cli_path == "/custom/claude"
    assert client._timeout == 120
    assert client._max_retries == 5


def test_build_args() -> None:
    args = ClaudeClient(cli_path="/usr/bin/claude")._build_args()
    assert args[:2] == ["/usr/bin/claude", "-p"]
    assert "stream-json" in args
    assert "--safe-mode" in args
    assert args[args.index("--tools") + 1] == ""


def test_build_args_gives_only_named_tools() -> None:
    args = ClaudeClient()._build_args(("WebSearch", "WebFetch"))
    assert args[args.index("--tools") + 1] == "WebSearch,WebFetch"
    assert args[args.index("--allowedTools") + 1] == "WebSearch,WebFetch"


def _failing_client(*errors: Exception, max_retries: int = 2) -> tuple[ClaudeClient, AsyncMock]:
    """적은 순서대로 실패하고 그 뒤에는 답하는 클라이언트."""
    client = ClaudeClient(cli_path="claude", max_retries=max_retries)
    execute = AsyncMock(side_effect=[*errors, ClaudeResponse(text="ok")])
    client._execute = execute  # type: ignore[method-assign]
    return client, execute


async def test_run_tries_again_after_a_passing_failure() -> None:
    client, execute = _failing_client(ClaudeTimeoutError("늦음"), ClaudeError("잠시 바쁨"))
    with patch("asyncio.sleep", new_callable=AsyncMock) as sleep:
        assert (await client.run("test")).text == "ok"
    assert execute.await_count == 3
    waits = [call.args[0] for call in sleep.await_args_list]
    assert waits == [RETRY_BASE_DELAY, RETRY_BASE_DELAY * 2]


async def test_run_gives_the_last_reason_when_every_try_fails() -> None:
    client, _ = _failing_client(ClaudeError("첫째"), ClaudeError("둘째"), max_retries=1)
    with (
        patch("asyncio.sleep", new_callable=AsyncMock),
        pytest.raises(ClaudeError, match="둘째"),
    ):
        await client.run("test")


async def test_run_does_not_repeat_what_cannot_succeed() -> None:
    client, execute = _failing_client(ClaudeUnavailableError("CLI 없음"))
    with pytest.raises(ClaudeUnavailableError):
        await client.run("test")
    assert execute.await_count == 1


@pytest.mark.asyncio
async def test_run_json_parses_response() -> None:
    async def _fake_execute(self, prompt, **_kwargs):
        return ClaudeResponse(text='{"key": "value"}')

    client = ClaudeClient(cli_path="claude")
    with patch.object(ClaudeClient, "_execute", _fake_execute):
        result = await client.run_json("test")

    assert result == {"key": "value"}


async def test_run_json_wraps_a_bare_list_only_when_asked() -> None:
    client = ClaudeClient()
    client.run = AsyncMock(return_value=ClaudeResponse(text='[{"a": 1}]'))  # type: ignore[method-assign]

    assert await client.run_json("p", list_key="items") == {"items": [{"a": 1}]}
    with pytest.raises(ValueError, match="JSON 객체가 아닌"):
        await client.run_json("p")


async def test_run_json_asks_again_when_the_format_is_wrong() -> None:
    client = ClaudeClient()
    client.run = AsyncMock(  # type: ignore[method-assign]
        side_effect=[ClaudeResponse(text="설명만 있음"), ClaudeResponse(text='{"a": 1}')]
    )
    assert await client.run_json("p") == {"a": 1}
