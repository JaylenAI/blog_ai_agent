"""서버에서 도는 실행을 한곳에서 띄우고, 이어 듣고, 멈춘다.

실행은 요청이나 화면 연결과 따로 돈다. 이벤트는 먼저 DB 에 남기고 나서 듣는 쪽에 보내므로,
연결이 끊기거나 화면을 새로 열어도 마지막으로 받은 것 다음부터 이어 받을 수 있다.
"""

import asyncio
from collections.abc import AsyncGenerator, Callable, Coroutine
from contextlib import aclosing, asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.claude.client import ClaudeClient
from app.config import settings
from app.db.repositories.pipeline_event_repo import PipelineEventRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.db.session import async_session_factory
from app.models.article import Article
from app.models.pipeline_event import PipelineEventRecord
from app.models.pipeline_run import (
    BUSY_STATUSES,
    OPEN_STATUSES,
    PipelineRun,
    PipelineStatus,
)
from app.pipeline.base import PipelineEvent
from app.pipeline.plan import writes_with_claude
from app.services.article_status import follow_run
from app.services.run_executor import RunExecutor
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)

STOPPED_BY_SERVER = "서버가 꺼져 멈췄습니다. 멈춘 단계부터 이어서 할 수 있습니다"
STOPPED_BY_USER = "생성을 취소했습니다"
QUEUED = "앞선 글이 끝나면 시작합니다"

# None 은 더 보낼 이벤트가 없다는 표시다.
_Listener = asyncio.Queue[PipelineEventRecord | None]
_ExecutorFactory = Callable[[AsyncSession], RunExecutor]


class _LiveRun:
    """돌고 있는 실행 하나와 그것을 듣는 쪽."""

    def __init__(self, run_id: int, work: Coroutine[None, None, None]) -> None:
        self.task = asyncio.create_task(work, name=f"run-{run_id}")
        self.listeners: set[_Listener] = set()

    def send(self, event: PipelineEventRecord | None) -> None:
        for listener in self.listeners:
            listener.put_nowait(event)


def _default_executor(session: AsyncSession) -> RunExecutor:
    return RunExecutor(session, ClaudeClient(), FileManager())


class RunManager:
    def __init__(
        self,
        sessions: async_sessionmaker[AsyncSession] = async_session_factory,
        executor: _ExecutorFactory = _default_executor,
    ) -> None:
        self._sessions = sessions
        self._executor = executor
        self._live: dict[int, _LiveRun] = {}
        self._turns = asyncio.Semaphore(settings.max_concurrent_runs)

    def launch(self, run_id: int) -> None:
        """실행을 시작한다. DB 에 저장(commit)된 실행이어야 한다."""
        # 검수를 곧바로 승인하면 앞 구간의 정리가 아직 끝나지 않았을 수 있다.
        previous = self._live.get(run_id)
        live = _LiveRun(run_id, self._work(run_id, previous.task if previous else None))
        self._live[run_id] = live
        live.task.add_done_callback(lambda task: self._finished(run_id, live, task))

    async def follow(
        self, run_id: int, *, after: int = 0
    ) -> AsyncGenerator[PipelineEventRecord, None]:
        """after 다음 이벤트부터 흘려보낸다. 지난 것을 먼저 보내고, 실행이 멈추면 끝난다."""
        listener: _Listener = asyncio.Queue()
        # 읽는 사이에 생긴 이벤트를 놓치지 않도록 DB 를 읽기 전에 듣기 시작한다.
        live = self._live.get(run_id)
        if live:
            live.listeners.add(listener)
        try:
            async with self._sessions() as session:
                past = await PipelineEventRepository(session).find_after(run_id, after)
            for event in past:
                after = event.id
                yield event
            while live and (fresh := await listener.get()) is not None:
                if fresh.id > after:
                    after = fresh.id
                    yield fresh
        finally:
            if live:
                live.listeners.discard(listener)

    async def last_event_id(self, run_id: int) -> int:
        async with self._sessions() as session:
            return await PipelineEventRepository(session).last_id(run_id)

    async def cancel(self, run_id: int) -> bool:
        """멈추고 취소로 적는다. 이미 끝난 실행이면 False."""
        async with self._stopped(run_id):
            return await self._settle(
                run_id,
                PipelineStatus.CANCELLED,
                "pipeline_cancelled",
                STOPPED_BY_USER,
                allowed=OPEN_STATUSES,
            )

    async def recover(self) -> None:
        """서버가 갑자기 꺼져 도는 중으로 남은 실행을 이어서 할 수 있는 상태로 바꾼다."""
        async with self._sessions() as session:
            left = [run.id for run in await PipelineRepository(session).find_busy()]
        for run_id in left:
            await self._interrupt(run_id)

    async def shutdown(self) -> None:
        for live in self._live.values():
            live.task.cancel()
        for run_id in list(self._live):
            async with self._stopped(run_id):
                await self._interrupt(run_id)

    @asynccontextmanager
    async def _stopped(self, run_id: int) -> AsyncGenerator[None, None]:
        """실행을 멈춘 채로 블록을 돌리고, 그다음에 듣는 쪽을 닫는다."""
        live = self._live.get(run_id)
        if live:
            live.task.cancel()
            await asyncio.wait([live.task])
        try:
            yield
        finally:
            if live:
                self._retire(run_id, live)

    async def _interrupt(self, run_id: int) -> None:
        if await self._settle(
            run_id,
            PipelineStatus.INTERRUPTED,
            "pipeline_interrupted",
            STOPPED_BY_SERVER,
            allowed=BUSY_STATUSES,
        ):
            logger.warning("실행 %d: %s", run_id, STOPPED_BY_SERVER)

    async def _work(self, run_id: int, previous: asyncio.Task[None] | None) -> None:
        if previous:
            await asyncio.wait([previous])
        try:
            async with self._sessions() as session:
                run = await PipelineRepository(session).find_by_id(run_id)
                if run is None:
                    return
                if not writes_with_claude(run):
                    await self._execute(session, run)
                    return
                if self._turns.locked():
                    await self._record(session, run, _event(run, "pipeline_queued", QUEUED))
                async with self._turns:
                    await self._execute(session, run)
        except Exception as e:
            logger.error("실행 %d 실패: %s", run_id, e, exc_info=True)
            await self._settle(
                run_id,
                PipelineStatus.FAILED,
                "pipeline_error",
                str(e) or type(e).__name__,
                allowed=BUSY_STATUSES,
            )

    async def _execute(self, session: AsyncSession, run: PipelineRun) -> None:
        async with aclosing(self._executor(session).execute(run)) as events:
            async for event in events:
                await self._record(session, run, event)

    async def _settle(
        self,
        run_id: int,
        status: PipelineStatus,
        event_type: str,
        message: str,
        *,
        allowed: tuple[PipelineStatus, ...],
    ) -> bool:
        async with self._sessions() as session:
            changed = await PipelineRepository(session).transition(
                run_id, allowed=allowed, to=status, error_message=message
            )
            if not changed:
                return False
            await session.commit()
            run = await session.get_one(PipelineRun, run_id)
            await self._record(session, run, _event(run, event_type, message))
            return True

    async def _record(self, session: AsyncSession, run: PipelineRun, event: PipelineEvent) -> None:
        # 화면은 이벤트를 받자마자 목록을 다시 읽는다. 글의 상태도 같은 저장에 담는다.
        follow_run(await session.get_one(Article, run.article_id), run)
        saved = await PipelineEventRepository(session).create(
            PipelineEventRecord(
                run_id=run.id,
                event_type=event.event_type,
                stage=event.stage,
                message=event.message,
                data=event.data,
            )
        )
        await session.commit()
        if live := self._live.get(run.id):
            live.send(saved)

    def _finished(self, run_id: int, live: _LiveRun, task: asyncio.Task[None]) -> None:
        # 멈춰서 끝났으면 멈춘 쪽이 이유를 남긴 뒤에 정리한다.
        if not task.cancelled():
            self._retire(run_id, live)

    def _retire(self, run_id: int, live: _LiveRun) -> None:
        if self._live.get(run_id) is live:
            del self._live[run_id]
        live.send(None)


def _event(run: PipelineRun, event_type: str, message: str) -> PipelineEvent:
    return PipelineEvent(
        event_type=event_type,
        stage=run.current_stage.value,
        message=message,
        data={"run_id": run.id, "article_id": run.article_id},
    )
