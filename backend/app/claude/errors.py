"""Claude CLI 가 답을 주지 못한 이유. 화면에 그대로 보여 줄 수 있는 말로 만든다."""

import re

from app.config import settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

DETAIL_MAX_CHARS = 300

_USAGE_LIMIT = re.compile(
    r"usage limit|spend limit|(hit|reached) your [^·|]*limit|credit balance", re.IGNORECASE
)
_SIGNED_OUT = re.compile(
    r"/login|not logged in|log ?in|sign-?in|authenticat|api key|oauth|401", re.IGNORECASE
)
_SIGNED_OUT_CODES = {"authentication_failed", "oauth_org_not_allowed", "cloud_credential_error"}


class ClaudeError(RuntimeError):
    """다시 부르면 나아질 수 있는 실패."""

    retryable = True


class ClaudeUnavailableError(ClaudeError):
    """사용 한도 · 로그인 · 설치처럼 사람이 손봐야 풀리는 실패. 다시 부르지 않는다."""

    retryable = False


class ClaudeTimeoutError(ClaudeError, TimeoutError):
    """정한 시간 안에 답이 오지 않았다."""


def signed_out_message() -> str:
    return (
        "Claude 에 로그인되어 있지 않습니다. 터미널에서 실행해 주세요: "
        f"{settings.claude_login_command}"
    )


def error_from(detail: str, *, code: str = "", exit_code: int = 0) -> ClaudeError:
    """CLI 가 남긴 글과 오류 종류로 어떤 실패인지 가린다."""
    detail = " ".join(detail.split())[:DETAIL_MAX_CHARS]
    if code == "billing_error" or _USAGE_LIMIT.search(detail):
        return ClaudeUnavailableError(f"Claude 사용 한도에 도달했습니다: {detail or code}")
    if code in _SIGNED_OUT_CODES or _SIGNED_OUT.search(detail):
        logger.warning("Claude 로그인이 필요합니다: %s", detail or code)
        return ClaudeUnavailableError(signed_out_message())
    reason = detail or code or f"이유를 남기지 않고 종료했습니다 (종료 코드 {exit_code})"
    return ClaudeError(f"Claude 가 답하지 못했습니다: {reason}")
