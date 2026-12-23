"""밖의 명령을 실행한다. 어떤 이유로 끝나든 그 명령이 띄운 자식까지 함께 거둔다."""

import asyncio
import contextlib
import os
import signal
from collections.abc import Sequence
from dataclasses import dataclass

STOP_GRACE_SECONDS = 1.5


@dataclass(frozen=True)
class CommandResult:
    code: int
    stdout: str
    stderr: str


async def run_command(args: Sequence[str], *, timeout: float) -> CommandResult:
    """끝날 때까지 기다려 출력을 돌려준다. timeout 을 넘기면 멈추고 TimeoutError 를 낸다."""
    process = await asyncio.create_subprocess_exec(
        *args,
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        start_new_session=True,
    )
    try:
        async with asyncio.timeout(timeout):
            stdout, stderr = await process.communicate()
            code = await process.wait()
    finally:
        await stop_group(process)
    return CommandResult(code, _text(stdout), _text(stderr))


async def stop_group(process: asyncio.subprocess.Process) -> None:
    """start_new_session 으로 띄운 명령과 그 자식을 멈춘다. 정상으로 끝났어도 남은 자식을 거둔다."""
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


def _text(output: bytes) -> str:
    return output.decode("utf-8", errors="replace").strip()
