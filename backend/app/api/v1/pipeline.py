from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query
from sse_starlette.sse import EventSourceResponse, ServerSentEvent

from app.config import settings
from app.dependencies import get_pipeline_service, get_run_manager, get_start_limiter
from app.exceptions import ConflictError
from app.models.pipeline_run import PipelineRun
from app.schemas.common import ApiResponse, Page
from app.schemas.pipeline import (
    CancelledRun,
    PipelineEventResponse,
    PipelineGuide,
    PipelineRunListItem,
    PipelineRunLog,
    PipelineRunQuery,
    PipelineRunResponse,
    PipelineRunResult,
    PipelineStartRequest,
    ReviseRequest,
    ValidateOnlyRequest,
)
from app.schemas.validation import ValidationReport
from app.services.pipeline_guide import pipeline_guide
from app.services.pipeline_service import PipelineService
from app.services.run_manager import RunManager
from app.services.start_limiter import StartLimiter

router = APIRouter()

Service = Annotated[PipelineService, Depends(get_pipeline_service)]
Runs = Annotated[RunManager, Depends(get_run_manager)]

_SUCCESS_EVENTS = {"pipeline_complete", "gate_pending"}


async def _stream(runs: RunManager, run_id: int, after: int) -> AsyncGenerator[ServerSentEvent]:
    async for event in runs.follow(run_id, after=after):
        yield ServerSentEvent(
            id=str(event.id),
            event=event.event_type,
            data=PipelineEventResponse.model_validate(event).model_dump_json(),
        )


class Launcher:
    """실행을 시작하는 요청이 모두 지나는 곳. 너무 잦으면 여기까지 오지 못한다."""

    def __init__(
        self,
        runs: Runs,
        limiter: Annotated[StartLimiter, Depends(get_start_limiter)],
    ) -> None:
        self._runs = runs
        self._limiter = limiter

    async def _launch(self, run: PipelineRun) -> int:
        """실행을 시작하고, 이번에 생길 이벤트 바로 앞의 순번을 돌려준다."""
        after = await self._runs.last_event_id(run.id)
        self._runs.launch(run.id)
        self._limiter.record()
        return after

    async def stream(self, run: PipelineRun) -> EventSourceResponse:
        after = await self._launch(run)
        return EventSourceResponse(
            _stream(self._runs, run.id, after), ping=settings.sse_ping_seconds
        )

    async def wait(self, run: PipelineRun) -> ApiResponse[PipelineRunResult]:
        after = await self._launch(run)
        events = [
            PipelineEventResponse.model_validate(event)
            async for event in self._runs.follow(run.id, after=after)
        ]
        success = bool(events) and events[-1].event_type in _SUCCESS_EVENTS
        reason = events[-1].message if events else "진행 기록이 없습니다"
        return ApiResponse(
            success=success,
            data=PipelineRunResult(events=events, run_id=run.id),
            error=None if success else reason,
        )


Launch = Annotated[Launcher, Depends()]


@router.post("/start")
async def start_pipeline(
    data: PipelineStartRequest, service: Service, launch: Launch
) -> ApiResponse[PipelineRunResult]:
    return await launch.wait(await _start(service, data))


@router.post("/start/stream")
async def start_pipeline_stream(
    data: PipelineStartRequest, service: Service, launch: Launch
) -> EventSourceResponse:
    return await launch.stream(await _start(service, data))


async def _start(service: PipelineService, data: PipelineStartRequest) -> PipelineRun:
    return await service.start(
        data.article_id,
        auto_gate_one=data.auto_gate_one,
        format_id=data.format_id,
        length=data.length,
    )


@router.post("/validate-only/stream")
async def validate_only_stream(
    data: ValidateOnlyRequest, service: Service, launch: Launch
) -> EventSourceResponse:
    return await launch.stream(await service.validate_only(data.article_id))


@router.get("/guide")
async def get_guide() -> ApiResponse[PipelineGuide]:
    """자료를 찾는 곳과 자동으로 검증하는 항목."""
    return ApiResponse(success=True, data=pipeline_guide())


@router.get("/runs")
async def list_runs(
    query: Annotated[PipelineRunQuery, Query()], service: Service
) -> ApiResponse[Page[PipelineRunListItem]]:
    """실행 기록을 거르고 한 쪽씩 돌려준다. 최근 것부터."""
    return ApiResponse(success=True, data=await service.search_runs(query))


@router.get("/runs/active")
async def list_active_runs(service: Service) -> ApiResponse[list[PipelineRunResponse]]:
    """도는 중이거나 검수를 기다리는 실행."""
    runs = await service.get_open_runs()
    return ApiResponse(success=True, data=[PipelineRunResponse.model_validate(r) for r in runs])


@router.get("/runs/{run_id}")
async def get_run(run_id: int, service: Service) -> ApiResponse[PipelineRunResponse]:
    run = await service.get_run(run_id)
    return ApiResponse(success=True, data=PipelineRunResponse.model_validate(run))


@router.get("/runs/{run_id}/log")
async def get_run_log(run_id: int, service: Service) -> ApiResponse[PipelineRunLog]:
    """지난 진행을 한 번에. 화면을 새로 열었을 때 이것으로 되살리고 /events 로 이어 듣는다."""
    run = await service.get_run(run_id)
    events = await service.get_events(run_id)
    return ApiResponse(
        success=True,
        data=PipelineRunLog(
            run=PipelineRunResponse.model_validate(run),
            events=[PipelineEventResponse.model_validate(event) for event in events],
        ),
    )


@router.get("/runs/{run_id}/events")
async def follow_run(
    run_id: int,
    service: Service,
    runs: Runs,
    after: Annotated[int, Query(ge=0)] = 0,
    last_event_id: Annotated[int | None, Header()] = None,
) -> EventSourceResponse:
    """after 다음 이벤트부터 이어 듣는다. 실행이 멈추거나 끝나면 닫힌다."""
    await service.get_run(run_id)
    start = max(after, last_event_id or 0)
    return EventSourceResponse(_stream(runs, run_id, start), ping=settings.sse_ping_seconds)


@router.get("/runs/{run_id}/validations")
async def get_validations(run_id: int, service: Service) -> ApiResponse[ValidationReport]:
    rows = await service.get_validations(run_id)
    return ApiResponse(success=True, data=ValidationReport.from_rows(rows))


@router.post("/runs/{run_id}/approve")
async def approve_gate(
    run_id: int, service: Service, launch: Launch
) -> ApiResponse[PipelineRunResult]:
    return await launch.wait(await service.approve(run_id))


@router.post("/runs/{run_id}/approve/stream")
async def approve_gate_stream(run_id: int, service: Service, launch: Launch) -> EventSourceResponse:
    return await launch.stream(await service.approve(run_id))


@router.post("/runs/{run_id}/reject-and-revise/stream")
async def revise_stream(
    run_id: int, body: ReviseRequest, service: Service, launch: Launch
) -> EventSourceResponse:
    """검수에서 적은 수정 요청을 반영하고 다시 검수를 기다린다."""
    return await launch.stream(await service.revise(run_id, body.feedback, body.sections))


@router.post("/runs/{run_id}/retry/stream")
async def resume_run_stream(run_id: int, service: Service, launch: Launch) -> EventSourceResponse:
    """실패했거나 멈춘 스테이지부터 이어 간다."""
    return await launch.stream(await service.resume(run_id))


@router.post("/runs/{run_id}/reject")
async def reject_gate(run_id: int, service: Service, runs: Runs) -> ApiResponse[CancelledRun]:
    await service.check_waiting(run_id)
    return await _cancel(runs, run_id)


@router.post("/runs/{run_id}/cancel")
async def cancel_run(run_id: int, service: Service, runs: Runs) -> ApiResponse[CancelledRun]:
    await service.check_cancellable(run_id)
    return await _cancel(runs, run_id)


async def _cancel(runs: RunManager, run_id: int) -> ApiResponse[CancelledRun]:
    if not await runs.cancel(run_id):
        raise ConflictError("그 사이에 이미 끝난 실행입니다")
    return ApiResponse(success=True, data=CancelledRun())
