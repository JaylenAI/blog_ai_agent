"""Claude CLI 프로세스 하나를 띄우고, 어떤 이유로 끝나든 자식까지 함께 거둔다."""

import asyncio
import contextlib
import os
import signal
from collections.abc import Callable, Sequence
from functools import lru_cache

from app.claude.errors import ClaudeError
from app.config import settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

# 한 줄에 응답 전체가 담겨 온다. 이보다 긴 줄은 정상 응답이 아니다.
MAX_LINE_BYTES = 16 * 1024 * 1024
STDERR_KEPT_BYTES = 4000
STOP_GRACE_SECONDS = 1.5
_CHUNK_BYTES = 64 * 1024


@lru_cache(maxsize=1)
def _slots() -> asyncio.Semaphore:
    """글을 여러 개 만들어도 한꺼번에 도는 CLI 수는 서버 전체에서 이만큼이다."""
    return asyncio.Semaphore(settings.max_claude_processes)


async def run_process(
    args: Sequence[str], *, stdin: str, timeout: float, on_line: Callable[[str], None]
) -> tuple[int, str]:
    """차례를 기다려 실행하고 (종료 코드, stderr 끝부분) 을 돌려준다.

    출력은 한 줄씩 on_line 에 넘기고 버린다. 기다린 시간은 timeout 에 넣지 않는다.
    """
    async with _slots():
        process = await asyncio.create_subprocess_exec(
            *args,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            limit=MAX_LINE_BYTES,
            start_new_session=True,
        )
        try:
            async with asyncio.timeout(timeout):
                _, _, stderr = await asyncio.gather(
                    _feed(process, stdin), _read_lines(process, on_line), _read_tail(process)
                )
                return await process.wait(), stderr
        finally:
            await _stop_group(process)


async def _feed(process: asyncio.subprocess.Process, text: str) -> None:
    assert process.stdin is not None
    # CLI 가 입력을 다 읽기 전에 끝날 수 있다. 이유는 출력과 종료 코드가 알려 준다.
    with contextlib.suppress(BrokenPipeError, ConnectionResetError):
        process.stdin.write(text.encode("utf-8"))
        await process.stdin.drain()
        process.stdin.close()


async def _read_lines(
    process: asyncio.subprocess.Process, on_line: Callable[[str], None]
) -> None:
    assert process.stdout is not None
    try:
        async for line in process.stdout:
            on_line(line.decode("utf-8", errors="replace"))
    except ValueError:  # 한 줄이 limit 을 넘었다
        raise ClaudeError(
            f"Claude 의 답이 너무 깁니다 ({MAX_LINE_BYTES // 1024**2}MB 초과)"
        ) from None


async def _read_tail(process: asyncio.subprocess.Process) -> str:
    assert process.stderr is not None
    tail = b""
    while chunk := await process.stderr.read(_CHUNK_BYTES):
        tail = (tail + chunk)[-STDERR_KEPT_BYTES:]
    return tail.decode("utf-8", errors="replace")


async def _stop_group(process: asyncio.subprocess.Process) -> None:
    """CLI 가 띄운 자식까지 멈춘다. 정상으로 끝났어도 남은 자식이 있으면 거둔다."""
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(process.pid, sig)
        except (ProcessLookupError, PermissionError):
            return
        if process.returncode is None:
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(process.wait(), STOP_GRACE_SECONDS)
        else:
            await asyncio.sleep(0)
