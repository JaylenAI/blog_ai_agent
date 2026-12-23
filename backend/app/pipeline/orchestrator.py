import asyncio
import contextlib
from collections.abc import AsyncGenerator
from dataclasses import replace
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus
from app.pipeline.base import PipelineEvent, Stage, StageInput, StageOutput
from app.services.webhook_service import dispatch_webhook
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
    """스테이지 하나를 돌리면서 진행 이벤트를 생기는 즉시 흘려보낸다."""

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
        clock = asyncio.get_running_loop().time
        deadline = clock() + self._timeout
        try:
            while True:
                try:
                    event = await asyncio.wait_for(self._events.get(), deadline - clock())
                except TimeoutError:
                    raise TimeoutError(
                        f"Stage {self._stage.name} 타임아웃 ({self._timeout:g}초)"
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
    def __init__(self, stages: list[Stage]) -> None:
        self._stages = stages

    def _get_timeout(self, stage_name: str) -> int:
        attr = STAGE_TIMEOUTS.get(stage_name)
        if attr:
            return getattr(settings, attr, settings.stage_timeout)
        return settings.stage_timeout

    async def execute(
        self,
        pipeline_run: PipelineRun,
        topic: str,
        slug: str,
        *,
        format_id: str = "concept",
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
        inner = self._execute(pipeline_run, topic, slug, format_id=format_id, session=session)
        async with contextlib.aclosing(inner) as events:
            async for event in events:
                yield replace(event, data={**event.data, **run_ref})

    async def _execute(
        self,
        pipeline_run: PipelineRun,
        topic: str,
        slug: str,
        *,
        format_id: str = "concept",
        session: AsyncSession,
    ) -> AsyncGenerator[PipelineEvent, None]:
        pipeline_run.status = PipelineStatus.RUNNING
        pipeline_run.started_at = datetime.now(UTC)
        await session.commit()

        stage_input = StageInput(
            article_id=pipeline_run.article_id,
            slug=slug,
            topic=topic,
            format_id=format_id,
        )

        durations: dict[str, float] = dict(pipeline_run.stage_durations or {})
        for stage in self._stages:
            pipeline_run.current_stage = PipelineStage(stage.name)
            await session.commit()

            yield PipelineEvent(
                event_type="stage_start",
                stage=stage.name,
                message=f"{stage.name} 스테이지 시작",
            )

            stage_start = datetime.now(UTC)
            timeout = self._get_timeout(stage.name)
            try:
                running = _StageTask(stage, stage_input, timeout)
                async with contextlib.aclosing(running.progress()) as events:
                    async for progress in events:
                        yield progress
                output = running.result()
            except Exception as e:
                elapsed = (datetime.now(UTC) - stage_start).total_seconds()
                durations[stage.name] = elapsed
                pipeline_run.stage_durations = durations
                logger.error("Stage %s 실패: %s", stage.name, e, exc_info=True)
                pipeline_run.status = PipelineStatus.FAILED
                pipeline_run.error_message = str(e)
                await session.commit()

                error_event = PipelineEvent(
                    event_type="stage_error",
                    stage=stage.name,
                    message=str(e),
                )
                yield error_event
                await dispatch_webhook("pipeline_error", {
                    "run_id": pipeline_run.id,
                    "article_id": pipeline_run.article_id,
                    "stage": stage.name,
                    "error": str(e),
                })
                return

            elapsed = (datetime.now(UTC) - stage_start).total_seconds()
            durations[stage.name] = round(elapsed, 2)
            pipeline_run.stage_durations = durations

            if not output.success:
                pipeline_run.status = PipelineStatus.FAILED
                pipeline_run.error_message = output.error
                await session.commit()

                yield PipelineEvent(
                    event_type="stage_error",
                    stage=stage.name,
                    message=output.error,
                )
                return

            if output.data.get("gate_pending"):
                pipeline_run.status = PipelineStatus.PAUSED
                await session.commit()

                gate_event = PipelineEvent(
                    event_type="gate_pending",
                    stage=stage.name,
                    message=f"{stage.name} 사용자 검수 대기",
                    data=output.data,
                )
                yield gate_event
                await dispatch_webhook("gate_pending", {
                    "run_id": pipeline_run.id,
                    "article_id": pipeline_run.article_id,
                    "stage": stage.name,
                })
                return

            stage_input = StageInput(
                article_id=pipeline_run.article_id,
                slug=slug,
                topic=topic,
                format_id=format_id,
                data=output.data,
            )

            yield PipelineEvent(
                event_type="stage_complete",
                stage=stage.name,
                message=f"{stage.name} 스테이지 완료",
                data=output.data,
            )

        pipeline_run.status = PipelineStatus.COMPLETED
        pipeline_run.completed_at = datetime.now(UTC)
        total = (pipeline_run.completed_at - pipeline_run.started_at).total_seconds()
        pipeline_run.duration_seconds = round(total, 2)
        await session.commit()

        yield PipelineEvent(
            event_type="pipeline_complete",
            stage="all",
            message="파이프라인 완료",
        )
        await dispatch_webhook("pipeline_complete", {
            "run_id": pipeline_run.id,
            "article_id": pipeline_run.article_id,
            "duration_seconds": pipeline_run.duration_seconds,
        })
