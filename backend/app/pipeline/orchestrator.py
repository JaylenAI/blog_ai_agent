import asyncio
import contextlib
import time
from collections.abc import AsyncGenerator
from dataclasses import replace

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus
from app.pipeline.base import PipelineEvent, Stage, StageInput, StageOutput
from app.utils.clock import utc_now
from app.utils.logger import get_logger

logger = get_logger(__name__)


STAGE_TIMEOUTS: dict[str, str] = {
    "router": "router_timeout",
    "researcher": "researcher_timeout",
    "outliner": "outliner_timeout",
    "generator": "generator_timeout",
    "validator": "validator_timeout",
    "publisher": "publisher_timeout",
}


class _StageTask:
    """스테이지 하나를 돌리면서 진행 이벤트를 생기는 즉시 흘려보낸다.

    제한 시간은 마지막 소식부터 잰다. 섹션이 많은 긴 글도 쓰고 있는 동안은 끊기지 않는다.
    """

    def __init__(self, stage: Stage, stage_input: StageInput, timeout: float) -> None:
        self._stage = stage
        self._timeout = timeout
        # None 은 스테이지가 끝났다는 표시다. 남은 이벤트 뒤에 들어가 순서가 지켜진다.
        self._events: asyncio.Queue[PipelineEvent | None] = asyncio.Queue()
        self._task = asyncio.create_task(
            stage.execute(stage_input, on_progress=self._events.put_nowait)
        )
        self._task.add_done_callback(lambda _: self._events.put_nowait(None))

    async def progress(self) -> AsyncGenerator[PipelineEvent, None]:
        try:
            while True:
                try:
                    event = await asyncio.wait_for(self._events.get(), self._timeout)
                except TimeoutError:
                    raise TimeoutError(
                        f"{self._timeout:g}초 동안 진행이 없어 중단했습니다"
                    ) from None
                if event is None:
                    return
                yield event
        finally:
            # 시간이 넘었거나 듣는 쪽이 그만두면 스테이지도 함께 멈춘다.
            if not self._task.done():
                self._task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await self._task

    def result(self) -> StageOutput:
        return self._task.result()


class PipelineOrchestrator:
    def __init__(self, stages: list[Stage], *, stage_timeout: float | None = None) -> None:
        """stage_timeout 은 화면에서 정한 기준 시간이다. 모든 스테이지가 같은 비율로 늘고 준다."""
        self._stages = stages
        self._time_scale = (stage_timeout or settings.stage_timeout) / settings.stage_timeout

    def _get_timeout(self, stage_name: str) -> float:
        base: float = settings.stage_timeout
        if attr := STAGE_TIMEOUTS.get(stage_name):
            base = getattr(settings, attr)
        return base * self._time_scale

    async def execute(
        self,
        pipeline_run: PipelineRun,
        stage_input: StageInput,
        *,
        session: AsyncSession,
    ) -> AsyncGenerator[PipelineEvent, None]:
        """스테이지를 차례로 실행하고 이벤트를 흘린다.

        모든 이벤트에 run_id 와 article_id 를 붙인다. 화면은 이 값으로 어느 글의
        진행인지 가리고 검수 창을 연다.
        """
        run_ref = {
            "run_id": pipeline_run.id,
            "article_id": pipeline_run.article_id,
        }
        inner = self._execute(pipeline_run, stage_input, session=session)
        async with contextlib.aclosing(inner) as events:
            async for event in events:
                yield replace(event, data={**event.data, **run_ref})

    async def _execute(
        self,
        pipeline_run: PipelineRun,
        stage_input: StageInput,
        *,
        session: AsyncSession,
    ) -> AsyncGenerator[PipelineEvent, None]:
        pipeline_run.status = PipelineStatus.RUNNING
        pipeline_run.started_at = pipeline_run.started_at or utc_now()
        pipeline_run.error_message = ""
        await session.commit()

        for stage in self._stages:
            pipeline_run.current_stage = PipelineStage(stage.name)
            await session.commit()

            yield PipelineEvent(
                event_type="stage_start",
                stage=stage.name,
                message=f"{stage.name} 스테이지 시작",
            )

            stage_start = time.monotonic()
            timeout = self._get_timeout(stage.name)
            try:
                running = _StageTask(stage, replace(stage_input, time_limit=timeout), timeout)
                async with contextlib.aclosing(running.progress()) as events:
                    async for progress in events:
                        yield progress
                output = running.result()
            except Exception as e:
                spent = self._add_time(pipeline_run, stage.name, stage_start)
                reason = str(e) or type(e).__name__
                logger.error("Stage %s 실패: %s", stage.name, reason, exc_info=True)
                pipeline_run.status = PipelineStatus.FAILED
                pipeline_run.error_message = reason
                await session.commit()

                yield PipelineEvent(
                    event_type="stage_error",
                    stage=stage.name,
                    message=reason,
                    data=spent,
                )
                return

            spent = self._add_time(pipeline_run, stage.name, stage_start)

            if not output.success:
                pipeline_run.status = PipelineStatus.FAILED
                pipeline_run.error_message = output.error
                await session.commit()

                yield PipelineEvent(
                    event_type="stage_error",
                    stage=stage.name,
                    message=output.error,
                    data=spent,
                )
                return

            if output.data.get("gate_pending"):
                pipeline_run.status = PipelineStatus.PAUSED
                await session.commit()

                yield PipelineEvent(
                    event_type="gate_pending",
                    stage=stage.name,
                    message=f"{stage.name} 사용자 검수 대기",
                    data=output.data,
                )
                return

            stage_input = replace(stage_input, data=output.data)

            yield PipelineEvent(
                event_type="stage_complete",
                stage=stage.name,
                message=f"{stage.name} 스테이지 완료",
                data={**output.data, **spent},
            )

        pipeline_run.status = PipelineStatus.COMPLETED
        pipeline_run.completed_at = utc_now()
        await session.commit()

        yield PipelineEvent(
            event_type="pipeline_complete",
            stage="all",
            message="파이프라인 완료",
        )

    @staticmethod
    def _add_time(run: PipelineRun, stage: str, started: float) -> dict[str, float]:
        """실제로 일한 시간을 더하고, 이벤트에 실을 모양으로 돌려준다.

        검수를 기다린 시간은 세지 않고, 다시 한 단계는 합친다.
        """
        spent = dict(run.stage_durations or {})
        spent[stage] = round(spent.get(stage, 0.0) + time.monotonic() - started, 2)
        run.stage_durations = spent
        run.duration_seconds = round(sum(spent.values()), 2)
        return {"stage_seconds": spent[stage]}
