"""가짜 CLI 와 빈 저장소로 백엔드를 띄운다. 쓰던 글과 설정은 건드리지 않는다.

사용법:
    uv run python scripts/serve_fake.py --port 8001

화면을 처음부터 끝까지 눌러 보는 시험(frontend/e2e)과, CLI 를 부르지 않고 화면을 고칠 때 쓴다.
저장소는 data/fake-<포트> 이고 띄울 때마다 비운다. 같은 폴더의 fake_claude.json 으로
CLI 가 느리거나 실패하는 상황을 만들 수 있다(tests/fakes/claude_cli.py 참고).
"""

import argparse
import os
import shutil
from pathlib import Path

import uvicorn

BACKEND = Path(__file__).resolve().parents[1]
FAKE_CLI = BACKEND / "tests" / "fakes" / "claude_cli.py"
HOST = "127.0.0.1"


def _isolate(store: Path) -> None:
    """설정을 읽기 전에 불러야 한다. 환경변수가 .env 보다 앞선다."""
    shutil.rmtree(store, ignore_errors=True)
    vault = store / "vault"
    vault.mkdir(parents=True)
    os.environ.update(
        DATABASE_URL=f"sqlite+aiosqlite:///{store / 'blog.db'}",
        DATA_DIR=str(store / "data"),
        SISYPHUS_DIR=str(store / "articles"),
        OBSIDIAN_VAULT_PATH=str(vault),
        TISTORY_BLOG_URL="",
        CLAUDE_CODE_PATH=str(FAKE_CLI),
        FAKE_CLAUDE_CONTROL=str(store / "fake_claude.json"),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="가짜 CLI 로 백엔드를 띄운다")
    parser.add_argument("--port", type=int, required=True)
    port = parser.parse_args().port
    _isolate(BACKEND / "data" / f"fake-{port}")
    uvicorn.run("app.main:app", app_dir=str(BACKEND), host=HOST, port=port)


if __name__ == "__main__":
    main()
