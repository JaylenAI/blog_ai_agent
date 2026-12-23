class DomainError(Exception):
    """Base domain error."""
    status_code: int = 400

    @property
    def headers(self) -> dict[str, str]:
        return {}


class NotFoundError(DomainError):
    status_code = 404


class ArticleNotFoundError(NotFoundError):
    def __init__(self) -> None:
        super().__init__("글을 찾을 수 없습니다")


class ConflictError(DomainError):
    status_code = 409


class InvalidStateError(DomainError):
    status_code = 400


class TooLargeError(DomainError):
    status_code = 413


class InvalidInputError(DomainError):
    status_code = 422


class TooManyRequestsError(DomainError):
    status_code = 429

    def __init__(self, message: str, *, retry_after: int) -> None:
        super().__init__(message)
        self.retry_after = retry_after

    @property
    def headers(self) -> dict[str, str]:
        return {"Retry-After": str(self.retry_after)}
