"""실패한 요청에는 모두 같은 모양({success, error})으로, 화면에 보여 줄 수 있는 이유를 답한다."""

from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.middleware.validation_messages import describe
from app.exceptions import DomainError
from app.schemas.common import ApiResponse
from app.utils.logger import get_logger

logger = get_logger(__name__)

UNEXPECTED = "서버에서 문제가 생겼습니다. 계속되면 서버 로그를 확인해 주세요"
# 앱이 아니라 웹 프레임워크가 스스로 거절한 요청.
_REFUSED = {
    404: "없는 주소입니다",
    405: "이 주소에서 할 수 없는 요청입니다",
}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def domain_error(request: Request, exc: DomainError) -> JSONResponse:
        logger.warning("%s: %s | path=%s", type(exc).__name__, exc, request.url.path)
        return _failure(exc.status_code, str(exc), exc.headers)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        message = describe(exc.errors())
        logger.warning("입력값 오류: %s | path=%s", message, request.url.path)
        return _failure(422, message)

    @app.exception_handler(HTTPException)
    async def refused_request(request: Request, exc: HTTPException) -> JSONResponse:
        logger.warning("%d %s | path=%s", exc.status_code, exc.detail, request.url.path)
        message = _REFUSED.get(exc.status_code, "요청을 처리할 수 없습니다")
        return _failure(exc.status_code, message, exc.headers)

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled error: %s | path=%s", exc, request.url.path, exc_info=True)
        return _failure(500, UNEXPECTED)


def _failure(
    status_code: int, message: str, headers: Mapping[str, str] | None = None
) -> JSONResponse:
    content = ApiResponse(success=False, error=message).model_dump()
    return JSONResponse(content, status_code=status_code, headers=headers)
