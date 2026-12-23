"""설치된 Chrome · Chromium 으로 HTML 을 그림으로 찍는다."""

import shutil
import tempfile
from pathlib import Path

from app.config import settings
from app.utils.command import run_command
from app.utils.logger import get_logger

logger = get_logger(__name__)

# BROWSER_PATH 를 비웠을 때 이 차례로 찾는다.
KNOWN_BROWSERS = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")


def find_browser() -> str | None:
    names = (settings.browser_path,) if settings.browser_path else KNOWN_BROWSERS
    return next((path for name in names if (path := shutil.which(name))), None)


def browser_flags() -> list[str]:
    """컨테이너 안에서는 Chrome 의 샌드박스를 만들 수 없어 끄고 띄운다."""
    return [] if settings.browser_sandbox else ["--no-sandbox"]


async def take_screenshot(html: Path, output: Path, *, width: int, height: int) -> bool:
    browser = find_browser()
    if browser is None:
        logger.warning("Chrome 이 없어 %s 을 그리지 않습니다", output.name)
        return False

    output.unlink(missing_ok=True)
    # 쓰고 있는 Chrome 의 프로필과 섞이지 않게 빈 프로필로 띄운다.
    with tempfile.TemporaryDirectory(prefix="blog-agent-", ignore_cleanup_errors=True) as profile:
        args = [
            browser,
            "--headless",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-first-run",
            *browser_flags(),
            f"--user-data-dir={profile}",
            f"--window-size={width},{height}",
            f"--screenshot={output.resolve()}",
            html.resolve().as_uri(),
        ]
        try:
            result = await run_command(args, timeout=settings.browser_timeout)
        except TimeoutError:
            logger.warning("Chrome 이 %s초 안에 끝나지 않았습니다", settings.browser_timeout)
            return False
        except OSError as e:
            logger.warning("Chrome 을 실행하지 못했습니다: %s", e)
            return False
    if result.code != 0 or not output.is_file():
        logger.warning("%s 을 그리지 못했습니다: %s", output.name, result.stderr[-300:])
        return False
    return True
