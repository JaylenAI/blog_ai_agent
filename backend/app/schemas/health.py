from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel


class Liveness(BaseModel):
    status: Literal["healthy"] = "healthy"
    timestamp: datetime
    version: str


class CheckStatus(StrEnum):
    """WARNING 은 글은 쓸 수 있지만 일부 기능이 빠지는 상태, DISABLED 는 설정하지 않은 상태."""

    OK = "ok"
    WARNING = "warning"
    ERROR = "error"
    DISABLED = "disabled"


class HealthCheck(BaseModel):
    status: CheckStatus
    message: str = ""
    # 무엇을 확인했는지. 실행 파일이나 폴더의 경로, 블로그 주소.
    target: str = ""
    version: str = ""


class HealthChecks(BaseModel):
    database: HealthCheck
    claude_cli: HealthCheck
    mermaid_cli: HealthCheck
    browser: HealthCheck
    obsidian_vault: HealthCheck
    tistory: HealthCheck


class HealthReport(BaseModel):
    status: Literal["healthy", "degraded"]
    timestamp: datetime
    version: str
    checks: HealthChecks
