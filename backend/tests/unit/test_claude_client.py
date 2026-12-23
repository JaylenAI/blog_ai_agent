from unittest.mock import AsyncMock, patch

import pytest

from app.claude.client import (
    DEFAULT_TIMEOUT,
    MAX_RETRIES,
    ClaudeClient,
    ClaudeResponse,
)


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


@pytest.mark.asyncio
async def test_run_retries_on_timeout() -> None:
    call_count = 0

    async def _fake_execute(self, prompt, **_kwargs):
        nonlocal call_count
        call_count += 1
        if call_count < 2:
            raise TimeoutError("timeout")
        return ClaudeResponse(text="ok")

    client = ClaudeClient(cli_path="claude", timeout=10, max_retries=2)
    with (
        patch.object(ClaudeClient, "_execute", _fake_execute),
        patch("asyncio.sleep", new_callable=AsyncMock),
    ):
        result = await client.run("test")

    assert result.text == "ok"
    assert call_count == 2


@pytest.mark.asyncio
async def test_run_retries_on_runtime_error() -> None:
    call_count = 0

    async def _fake_execute(self, prompt, **_kwargs):
        nonlocal call_count
        call_count += 1
        if call_count <= 2:
            raise RuntimeError("CLI crash")
        return ClaudeResponse(text="recovered")

    client = ClaudeClient(cli_path="claude", timeout=10, max_retries=2)
    with (
        patch.object(ClaudeClient, "_execute", _fake_execute),
        patch("asyncio.sleep", new_callable=AsyncMock),
    ):
        result = await client.run("test")

    assert result.text == "recovered"
    assert call_count == 3


@pytest.mark.asyncio
async def test_run_exhausts_retries() -> None:
    async def _fake_execute(self, prompt, **_kwargs):
        raise RuntimeError("always fails")

    client = ClaudeClient(cli_path="claude", timeout=10, max_retries=1)
    with (
        patch.object(ClaudeClient, "_execute", _fake_execute),
        patch("asyncio.sleep", new_callable=AsyncMock),
        pytest.raises(RuntimeError, match="always fails"),
    ):
        await client.run("test")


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
