import asyncio
import shutil
from datetime import UTC, datetime

import httpx
from fastapi import APIRouter, Depends

from app.config import settings
from app.dependencies import get_user_settings
from app.schemas.common import ApiResponse
from app.services.user_settings import UserSettings
from app.version import VERSION

router = APIRouter()


@router.get("/health")
async def health_check() -> ApiResponse[dict]:
    return ApiResponse(
        success=True,
        data={
            "status": "healthy",
            "timestamp": datetime.now(UTC).isoformat(),
            "version": VERSION,
        },
    )


@router.get("/health/detailed")
async def health_detailed(
    user_settings: UserSettings = Depends(get_user_settings),
) -> ApiResponse[dict]:
    checks: dict[str, dict] = {}

    try:
        from sqlalchemy import text

        from app.db.session import async_session_factory
        async with async_session_factory() as session:
            await session.execute(text("SELECT 1"))
        checks["database"] = {"status": "ok"}
    except Exception as e:
        checks["database"] = {"status": "error", "message": str(e)}

    claude_path = shutil.which(settings.claude_code_path)
    if claude_path:
        try:
            proc = await asyncio.create_subprocess_exec(
                settings.claude_code_path, "--version",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=10)
            checks["claude_cli"] = {
                "status": "ok",
                "path": claude_path,
                "version": stdout.decode().strip(),
            }
        except (TimeoutError, OSError):
            checks["claude_cli"] = {"status": "error", "message": "실행 실패"}
    else:
        checks["claude_cli"] = {
            "status": "error",
            "message": f"'{settings.claude_code_path}' 경로를 찾을 수 없음",
        }

    mmdc_path = shutil.which("mmdc")
    checks["mermaid_cli"] = (
        {"status": "ok", "path": mmdc_path}
        if mmdc_path
        else {"status": "warning", "message": "mmdc 미설치 (다이어그램 렌더링 불가)"}
    )

    vault = user_settings.obsidian.vault_path
    if vault:
        from pathlib import Path
        checks["obsidian_vault"] = (
            {"status": "ok", "path": vault}
            if Path(vault).is_dir()
            else {"status": "warning", "message": f"경로 없음: {vault}"}
        )
    else:
        checks["obsidian_vault"] = {"status": "disabled", "message": "설정 안 됨"}

    blog_url = user_settings.profile.blog_url
    if blog_url:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                resp = await client.get(blog_url, follow_redirects=True)
            checks["tistory"] = {
                "status": "ok" if resp.status_code < 400 else "warning",
                "blog_url": blog_url,
                "http_status": resp.status_code,
            }
        except Exception as e:
            checks["tistory"] = {
                "status": "error",
                "blog_url": blog_url,
                "message": str(e),
            }
    else:
        checks["tistory"] = {"status": "disabled", "message": "블로그 URL 미설정"}

    overall = "healthy"
    if any(c["status"] == "error" for c in checks.values()):
        overall = "degraded"

    return ApiResponse(
        success=True,
        data={
            "status": overall,
            "timestamp": datetime.now(UTC).isoformat(),
            "version": VERSION,
            "checks": checks,
        },
    )
