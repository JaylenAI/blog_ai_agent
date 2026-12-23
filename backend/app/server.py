"""서버를 띄우는 한 곳. 주소와 포트는 설정(BACKEND_HOST · BACKEND_PORT)이 정한다."""

from pathlib import Path

import uvicorn

from app.config import settings

APP_DIR = Path(__file__).resolve().parent


def serve(*, reload: bool = False) -> None:
    uvicorn.run(
        "app.main:app",
        host=settings.backend_host,
        port=settings.backend_port,
        # 도는 실행을 프로세스 안에서 관리하므로 둘 이상 띄우면 서로를 모른다.
        workers=1,
        reload=reload,
        # 글을 만드는 폴더까지 지켜보면 그곳에 생긴 파일 때문에 도는 실행이 죽는다.
        reload_dirs=[str(APP_DIR)] if reload else None,
    )
