"""글을 쓰고 발행하는 데 필요한 것들이 지금 쓸 수 있는 상태인지 한꺼번에 확인한다."""

import asyncio
import json
import shutil
from pathlib import Path

import httpx
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.claude.errors import signed_out_message
from app.config import settings
from app.schemas.health import CheckStatus, HealthCheck, HealthChecks, HealthReport
from app.services.user_settings import UserSettings
from app.utils.browser import find_browser
from app.utils.clock import utc_now
from app.utils.command import run_command
from app.utils.logger import get_logger
from app.version import VERSION

logger = get_logger(__name__)

# 실행 파일이 바뀌지 않으면 버전도 그대로다. CLI 를 띄우는 데는 수백 ms 가 든다.
_versions: dict[tuple[str, int], str] = {}


class HealthService:
    def __init__(self, session: AsyncSession, user_settings: UserSettings) -> None:
        self._session = session
        self._user_settings = user_settings

    async def report(self) -> HealthReport:
        database, claude, mermaid, blog = await asyncio.gather(
            self._database(), _claude_cli(), _mermaid_cli(), self._blog()
        )
        checks = HealthChecks(
            database=database,
            claude_cli=claude,
            mermaid_cli=mermaid,
            browser=_browser(),
            obsidian_vault=self._vault(),
            tistory=blog,
        )
        statuses = [check.status for _, check in checks]
        return HealthReport(
            status="degraded" if CheckStatus.ERROR in statuses else "healthy",
            timestamp=utc_now(),
            version=VERSION,
            checks=checks,
        )

    async def _database(self) -> HealthCheck:
        try:
            await self._session.execute(text("SELECT 1"))
        except SQLAlchemyError as e:
            logger.error("DB 를 확인하지 못했습니다: %s", e)
            return _error("DB 를 읽지 못했습니다. 서버 로그를 확인해 주세요")
        return HealthCheck(status=CheckStatus.OK)

    def _vault(self) -> HealthCheck:
        vault = self._user_settings.obsidian.vault_path
        if not vault:
            return HealthCheck(status=CheckStatus.DISABLED, message="Obsidian 폴더를 정하지 않음")
        if not Path(vault).is_dir():
            return _warning("폴더가 없습니다", target=vault)
        return HealthCheck(status=CheckStatus.OK, target=vault)

    async def _blog(self) -> HealthCheck:
        url = self._user_settings.profile.blog_url
        if not url:
            return HealthCheck(status=CheckStatus.DISABLED, message="블로그 주소를 적지 않음")
        try:
            async with httpx.AsyncClient(
                timeout=settings.health_timeout, follow_redirects=True
            ) as client:
                response = await client.get(url)
        except (httpx.HTTPError, httpx.InvalidURL) as e:
            logger.warning("블로그에 연결하지 못했습니다 (%s): %r", url, e)
            return _error("블로그에 연결하지 못했습니다", target=url)
        if response.is_error:
            return _warning(f"블로그가 오류로 답했습니다 (HTTP {response.status_code})", target=url)
        return HealthCheck(status=CheckStatus.OK, target=url)


async def _claude_cli() -> HealthCheck:
    path = shutil.which(settings.claude_code_path)
    if path is None:
        return _error("Claude CLI 가 없어 글을 쓸 수 없습니다", target=settings.claude_code_path)
    try:
        version = await _version(path)
        logged_out = await _is_logged_out(path)
    except TimeoutError:
        return _error(f"{settings.health_timeout}초 안에 답하지 않았습니다", target=path)
    except OSError as e:
        return _error(f"실행하지 못했습니다: {e.strerror}", target=path)
    if not version:
        return _error("버전을 답하지 않았습니다", target=path)
    if logged_out:
        return _error(signed_out_message(), target=path)
    return HealthCheck(status=CheckStatus.OK, target=path, version=version)


async def _version(path: str) -> str:
    key = (path, Path(path).stat().st_mtime_ns)
    if key not in _versions:
        result = await run_command([path, "--version"], timeout=settings.health_timeout)
        if result.code != 0:
            logger.warning("%s --version 실패: %s", path, result.stderr)
            return ""
        _versions[key] = result.stdout
    return _versions[key]


async def _is_logged_out(path: str) -> bool:
    """CLI 가 로그인하지 않았다고 분명히 답할 때만 참이다. 모르면 글을 쓸 때 알게 된다."""
    result = await run_command([path, "auth", "status"], timeout=settings.health_timeout)
    try:
        answer = json.loads(result.stdout)
    except ValueError:
        return False
    return isinstance(answer, dict) and answer.get("loggedIn") is False


async def _mermaid_cli() -> HealthCheck:
    path = shutil.which(settings.mermaid_cli_path)
    if path is None:
        return _warning("Mermaid CLI 가 없어 다이어그램을 발행 화면에서 그립니다")
    try:
        version = await _version(path)
    except (TimeoutError, OSError) as e:
        logger.warning("%s 를 실행하지 못했습니다: %r", path, e)
        version = ""
    if not version:
        message = "Mermaid CLI 가 실행되지 않아 다이어그램을 발행 화면에서 그립니다"
        return _warning(message, target=path)
    return HealthCheck(status=CheckStatus.OK, target=path, version=version)


def _browser() -> HealthCheck:
    path = find_browser()
    if path is None:
        return _warning("Chrome 이 없어 썸네일을 만들지 않습니다", target=settings.browser_path)
    return HealthCheck(status=CheckStatus.OK, target=path)


def _error(message: str, *, target: str = "") -> HealthCheck:
    return HealthCheck(status=CheckStatus.ERROR, message=message, target=target)


def _warning(message: str, *, target: str = "") -> HealthCheck:
    return HealthCheck(status=CheckStatus.WARNING, message=message, target=target)
