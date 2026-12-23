import asyncio
import json
from collections.abc import AsyncGenerator, Sequence
from dataclasses import dataclass

from app.claude.parser import StreamEvent, extract_json, parse_stream_line
from app.config import settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

# 사용자가 자기 Claude Code 에 붙여 둔 지침 · 훅 · MCP 서버를 불러오지 않는다. 글마다 수만
# 토큰이 더 들고, 외부 문서를 읽는 단계에 글쓰기와 상관없는 도구까지 열린다.
ISOLATION_ARGS = ("--safe-mode", "--no-session-persistence")

DEFAULT_TIMEOUT = 300
MAX_RETRIES = 2
RETRY_BASE_DELAY = 2.0


@dataclass(frozen=True)
class ClaudeResponse:
    text: str
    session_id: str = ""
    cost_usd: float = 0.0


class ClaudeClient:
    def __init__(
        self,
        cli_path: str | None = None,
        *,
        timeout: int = DEFAULT_TIMEOUT,
        max_retries: int = MAX_RETRIES,
    ) -> None:
        self._cli_path = cli_path or settings.claude_code_path
        self._timeout = timeout
        self._max_retries = max_retries

    def _build_args(
        self,
        prompt: str,
        tools: Sequence[str] = (),
    ) -> list[str]:
        """tools 에 적은 도구만 준다. 비우면 글자로 답하는 것 말고는 아무것도 할 수 없다."""
        names = ",".join(tools)
        args = [
            self._cli_path,
            "-p", prompt,
            "--output-format", "stream-json",
            "--verbose",
            *ISOLATION_ARGS,
            "--tools", names,
        ]
        if names:
            args.extend(["--allowedTools", names])
        return args

    async def _execute(
        self,
        prompt: str,
        *,
        tools: Sequence[str] = (),
    ) -> ClaudeResponse:
        args = self._build_args(prompt, tools)

        process = await asyncio.create_subprocess_exec(
            *args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        try:
            stdout_bytes, stderr_bytes = await asyncio.wait_for(
                process.communicate(), timeout=self._timeout
            )
        except TimeoutError:
            process.kill()
            await process.wait()
            raise

        if process.returncode != 0:
            error_msg = stderr_bytes.decode(
                "utf-8", errors="replace"
            )
            raise RuntimeError(
                f"Claude CLI failed (exit {process.returncode})"
                f": {error_msg[:500]}"
            )

        result_text = ""
        session_id = ""
        cost_usd = 0.0

        for line in stdout_bytes.decode("utf-8").splitlines():
            event = parse_stream_line(line)
            if event is None:
                continue
            if event.event_type == "result":
                result_text = event.text
                try:
                    raw = json.loads(line)
                    session_id = raw.get("session_id", "")
                    cost_usd = raw.get("cost_usd", 0.0)
                except json.JSONDecodeError:
                    pass

        return ClaudeResponse(
            text=result_text,
            session_id=session_id,
            cost_usd=cost_usd,
        )

    async def run(
        self,
        prompt: str,
        *,
        timeout: int | None = None,
        tools: Sequence[str] = (),
    ) -> ClaudeResponse:
        logger.info("Claude CLI 실행: %s...", prompt[:80])
        saved_timeout = self._timeout
        if timeout is not None:
            self._timeout = timeout

        try:
            last_error: Exception | None = None
            for attempt in range(self._max_retries + 1):
                try:
                    return await self._execute(prompt, tools=tools)
                except TimeoutError:
                    last_error = TimeoutError(
                        f"Claude CLI 타임아웃 ({self._timeout}초)"
                    )
                    logger.warning(
                        "Claude CLI 타임아웃 (시도 %d/%d)",
                        attempt + 1,
                        self._max_retries + 1,
                    )
                except RuntimeError as e:
                    last_error = e
                    logger.warning(
                        "Claude CLI 실패 (시도 %d/%d): %s",
                        attempt + 1,
                        self._max_retries + 1,
                        e,
                    )

                if attempt < self._max_retries:
                    delay = RETRY_BASE_DELAY * (2 ** attempt)
                    await asyncio.sleep(delay)

            raise last_error or RuntimeError("Claude CLI 실행 실패")
        finally:
            self._timeout = saved_timeout

    async def run_json(
        self,
        prompt: str,
        *,
        timeout: int | None = None,
        tools: Sequence[str] = (),
        list_key: str | None = None,
    ) -> dict:
        """응답에서 JSON 객체를 꺼낸다.

        list_key 를 주면 모델이 바깥 객체를 빼고 배열만 보냈을 때 그 이름으로 감싼다.
        """
        response = await self.run(
            prompt,
            timeout=timeout,
            tools=tools,
        )
        parsed = extract_json(response.text)
        if isinstance(parsed, list) and list_key:
            return {list_key: parsed}
        if not isinstance(parsed, dict):
            raise ValueError(f"JSON 객체가 아닌 응답: {response.text[:200]}")
        return parsed

    async def stream(self, prompt: str) -> AsyncGenerator[StreamEvent, None]:
        args = self._build_args(prompt)
        logger.info("Claude CLI 스트림 시작: %s...", prompt[:80])

        process = await asyncio.create_subprocess_exec(
            *args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        assert process.stdout is not None
        async for raw_line in process.stdout:
            decoded = raw_line.decode("utf-8")
            event = parse_stream_line(decoded)
            if event is not None:
                yield event

        await process.wait()

        if process.returncode != 0:
            assert process.stderr is not None
            stderr_bytes = await process.stderr.read()
            error_msg = stderr_bytes.decode("utf-8", errors="replace")
            raise RuntimeError(f"Claude CLI stream failed: {error_msg}")
