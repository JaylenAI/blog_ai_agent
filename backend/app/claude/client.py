import asyncio
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from app.claude.errors import ClaudeError, ClaudeTimeoutError, ClaudeUnavailableError, error_from
from app.claude.parser import ResultCollector, extract_json
from app.claude.process import run_process
from app.config import settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

# 사용자가 자기 Claude Code 에 붙여 둔 지침 · 훅 · MCP 서버를 불러오지 않는다. 글마다 수만
# 토큰이 더 들고, 외부 문서를 읽는 단계에 글쓰기와 상관없는 도구까지 열린다.
ISOLATION_ARGS = ("--safe-mode", "--no-session-persistence")

DEFAULT_TIMEOUT = 300
MAX_RETRIES = 2
RETRY_BASE_DELAY = 2.0
# 형식이 어긋난 답은 같은 질문을 한 번 더 하면 대개 맞게 온다.
JSON_ATTEMPTS = 2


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

    def _build_args(self, tools: Sequence[str] = ()) -> list[str]:
        """tools 에 적은 도구만 준다. 비우면 글자로 답하는 것 말고는 아무것도 할 수 없다.

        프롬프트는 표준 입력으로 보낸다. 인자로 넘기면 긴 글에서 운영체제 한도를 넘고,
        글 내용이 프로세스 목록에 그대로 보인다.
        """
        names = ",".join(tools)
        args = [
            self._cli_path,
            "-p",
            "--output-format", "stream-json",
            "--verbose",
            *ISOLATION_ARGS,
            "--tools", names,
        ]
        if names:
            args.extend(["--allowedTools", names])
        return args

    async def _execute(
        self, prompt: str, *, timeout: float, tools: Sequence[str] = ()
    ) -> ClaudeResponse:
        result = ResultCollector()
        try:
            exit_code, stderr = await run_process(
                self._build_args(tools), stdin=prompt, timeout=timeout, on_line=result.feed
            )
        except TimeoutError:
            raise ClaudeTimeoutError(
                f"Claude 가 {timeout:g}초 안에 답하지 않았습니다"
            ) from None
        except FileNotFoundError:
            raise ClaudeUnavailableError(
                f"Claude CLI 를 찾을 수 없습니다: {self._cli_path}"
            ) from None

        if exit_code != 0 or result.is_error or not result.finished:
            raise error_from(result.text or stderr, code=result.error_code, exit_code=exit_code)
        return ClaudeResponse(
            text=result.text, session_id=result.session_id, cost_usd=result.cost_usd
        )

    async def run(
        self,
        prompt: str,
        *,
        timeout: float | None = None,
        tools: Sequence[str] = (),
    ) -> ClaudeResponse:
        """timeout 은 한 번 부를 때의 제한 시간이다."""
        logger.info("Claude CLI 실행: %s...", prompt[:80])
        attempts = self._max_retries + 1
        for attempt in range(1, attempts + 1):
            try:
                return await self._execute(prompt, timeout=timeout or self._timeout, tools=tools)
            except ClaudeError as e:
                logger.warning("Claude CLI 실패 (시도 %d/%d): %s", attempt, attempts, e)
                if attempt == attempts or not e.retryable:
                    raise
            await asyncio.sleep(RETRY_BASE_DELAY * 2 ** (attempt - 1))
        raise AssertionError("도달할 수 없는 자리")

    async def run_json(
        self,
        prompt: str,
        *,
        timeout: float | None = None,
        tools: Sequence[str] = (),
        list_key: str | None = None,
    ) -> dict[str, Any]:
        """응답에서 JSON 객체를 꺼낸다.

        list_key 를 주면 모델이 바깥 객체를 빼고 배열만 보냈을 때 그 이름으로 감싼다.
        """
        for attempt in range(1, JSON_ATTEMPTS + 1):
            response = await self.run(prompt, timeout=timeout, tools=tools)
            try:
                return _parse_object(response.text, list_key)
            except ValueError as e:
                logger.warning("JSON 응답 오류 (시도 %d/%d): %s", attempt, JSON_ATTEMPTS, e)
                if attempt == JSON_ATTEMPTS:
                    raise
        raise AssertionError("도달할 수 없는 자리")


def _parse_object(text: str, list_key: str | None) -> dict[str, Any]:
    parsed = extract_json(text)
    if isinstance(parsed, list) and list_key:
        return {list_key: parsed}
    if not isinstance(parsed, dict):
        raise ValueError(f"JSON 객체가 아닌 응답: {text[:200]}")
    return parsed
