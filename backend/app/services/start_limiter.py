import math
import time
from collections import deque

from app.config import settings
from app.exceptions import TooManyRequestsError
from app.utils.logger import get_logger

logger = get_logger(__name__)


class StartLimiter:
    """잘못된 반복 호출이 실행을 끝없이 쌓지 못하게 한다.

    Claude CLI 를 부르는 요청만 센다. 읽기와 그림은 세지 않는다 — 그림이 많은 글을
    몇 편만 넘겨 봐도 요청이 수십 개라, 함께 세면 화면이 먼저 막힌다.
    구독 하나와 이 PC 의 메모리를 지키는 것이라 누가 보냈는지는 가리지 않는다.
    """

    def __init__(self, limit: int | None = None, window: float | None = None) -> None:
        self._limit = settings.max_starts_per_window if limit is None else limit
        self._window = settings.start_window_seconds if window is None else window
        self._started: deque[float] = deque()

    def check(self) -> None:
        now = time.monotonic()
        while self._started and self._started[0] <= now - self._window:
            self._started.popleft()
        if len(self._started) < self._limit:
            return
        wait = math.ceil(self._started[0] + self._window - now)
        logger.warning("실행 시작이 %d초 안에 %d번을 넘음", self._window, self._limit)
        raise TooManyRequestsError(
            f"글쓰기를 너무 자주 시작했습니다. {wait}초 뒤에 다시 시도해 주세요", retry_after=wait
        )

    def record(self) -> None:
        """실제로 시작한 것만 센다. 거절된 요청까지 세면 고쳐서 다시 보낼 기회가 줄어든다."""
        self._started.append(time.monotonic())
