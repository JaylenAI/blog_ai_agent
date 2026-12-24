import asyncio
import time
from dataclasses import replace
from unittest.mock import ANY, AsyncMock, MagicMock

import pytest

from app.config import settings
from app.pipeline.base import PipelineEvent, ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.orchestrator import PipelineOrchestrator


class FakeStage(Stage):
    def __init__(self, stage_name: str, output: StageOutput) -> None:
        self._name = stage_name
        self._output = output

    @property
    def name(self) -> str:
        return self._name

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        return self._output


class FailingStage(Stage):
    @property
    def name(self) -> str:
        return "router"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        raise RuntimeError("Stage exploded")


RUN_REF = {"run_id": 7, "article_id": 1}
STAGE_INPUT = StageInput(article_id=1, slug="test-slug", topic="테스트 주제")


def _mock_pipeline_run() -> MagicMock:
    run = MagicMock()
    run.id = RUN_REF["run_id"]
    run.article_id = RUN_REF["article_id"]
    run.status = None
    run.started_at = None
    run.completed_at = None
    run.current_stage = None
    run.error_message = ""
    run.stage_durations = {}
    return run


def _mock_session() -> AsyncMock:
    return AsyncMock()


async def _collect_events(
    orchestrator: PipelineOrchestrator,
) -> list[PipelineEvent]:
    events = []
    async for event in orchestrator.execute(
        _mock_pipeline_run(), STAGE_INPUT, session=_mock_session()
    ):
        events.append(event)
    return events


async def test_single_stage_success() -> None:
    stage = FakeStage(
        "router",
        StageOutput(stage_name="router", success=True, data={"slug": "test"}),
    )
    events = await _collect_events(PipelineOrchestrator([stage]))

    assert len(events) == 3
    assert events[0].event_type == "stage_start"
    assert events[0].stage == "router"
    assert events[1].event_type == "stage_complete"
    # 단계에 걸린 시간을 함께 싣는다. 화면이 단계별 시간을 그대로 보여 준다.
    assert events[1].data == {"slug": "test", "stage_seconds": ANY, **RUN_REF}
    assert events[2].event_type == "pipeline_complete"


async def test_multi_stage_success() -> None:
    stages = [
        FakeStage("router", StageOutput(stage_name="router", success=True, data={"a": 1})),
        FakeStage("researcher", StageOutput(stage_name="researcher", success=True, data={"b": 2})),
    ]
    events = await _collect_events(PipelineOrchestrator(stages))

    assert len(events) == 5
    assert events[0].event_type == "stage_start"
    assert events[1].event_type == "stage_complete"
    assert events[2].event_type == "stage_start"
    assert events[3].event_type == "stage_complete"
    assert events[4].event_type == "pipeline_complete"


class ProgressStage(FakeStage):
    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        assert on_progress is not None
        on_progress(
            PipelineEvent(
                event_type="stage_progress",
                stage=self.name,
                message="진행",
                data={"completed_sections": 1},
            )
        )
        return self._output


async def test_every_event_carries_run_and_article_id() -> None:
    """화면은 이 값으로 어느 글의 진행인지 가리고 검수 창을 연다."""
    stages = [
        ProgressStage("generator", StageOutput(stage_name="generator", success=True, data={})),
        FakeStage(
            "gate_two",
            StageOutput(stage_name="gate_two", success=True, data={"gate_pending": True}),
        ),
    ]
    events = await _collect_events(PipelineOrchestrator(stages))

    assert {"stage_start", "stage_progress", "gate_pending"} <= {e.event_type for e in events}
    for event in events:
        assert {k: event.data.get(k) for k in RUN_REF} == RUN_REF, event


async def test_failed_stage_event_carries_run_id() -> None:
    events = await _collect_events(PipelineOrchestrator([FailingStage()]))

    assert events[-1].event_type == "stage_error"
    assert events[-1].data["run_id"] == RUN_REF["run_id"]


async def test_stage_returns_failure() -> None:
    stage = FakeStage(
        "router",
        StageOutput(stage_name="router", success=False, error="something went wrong"),
    )
    events = await _collect_events(PipelineOrchestrator([stage]))

    assert len(events) == 2
    assert events[0].event_type == "stage_start"
    assert events[1].event_type == "stage_error"
    assert events[1].message == "something went wrong"


async def test_stage_raises_exception() -> None:
    events = await _collect_events(PipelineOrchestrator([FailingStage()]))

    assert len(events) == 2
    assert events[0].event_type == "stage_start"
    assert events[1].event_type == "stage_error"
    assert "Stage exploded" in events[1].message


async def test_pipeline_stops_on_failure() -> None:
    stages = [
        FakeStage("router", StageOutput(stage_name="router", success=False, error="fail")),
        FakeStage("researcher", StageOutput(stage_name="researcher", success=True, data={})),
    ]
    events = await _collect_events(PipelineOrchestrator(stages))

    assert len(events) == 2
    stage_names = [e.stage for e in events]
    assert "researcher" not in stage_names


async def test_gate_pending_pauses_pipeline() -> None:
    gate = FakeStage(
        "gate_one",
        StageOutput(
            stage_name="gate_one",
            success=True,
            data={"gate_pending": True, "outline": [{"heading": "1. 들어가며"}]},
        ),
    )
    generator = FakeStage(
        "generator",
        StageOutput(stage_name="generator", success=True, data={}),
    )

    events = await _collect_events(PipelineOrchestrator([gate, generator]))

    event_types = [e.event_type for e in events]
    assert "gate_pending" in event_types
    assert "pipeline_complete" not in event_types

    started_stages = [e.stage for e in events if e.event_type == "stage_start"]
    assert "generator" not in started_stages


async def test_gate_not_pending_continues() -> None:
    gate = FakeStage(
        "gate_one",
        StageOutput(
            stage_name="gate_one",
            success=True,
            data={"outline": [{"heading": "1. 들어가며"}]},
        ),
    )
    generator = FakeStage(
        "generator",
        StageOutput(stage_name="generator", success=True, data={"done": True}),
    )

    events = await _collect_events(PipelineOrchestrator([gate, generator]))

    event_types = [e.event_type for e in events]
    assert "gate_pending" not in event_types
    assert "pipeline_complete" in event_types


async def test_data_flows_between_stages() -> None:
    received_data: list[dict] = []

    class CapturingStage(Stage):
        @property
        def name(self) -> str:
            return "researcher"

        async def execute(
            self,
            stage_input: StageInput,
            on_progress: ProgressCallback | None = None,
        ) -> StageOutput:
            received_data.append(stage_input.data)
            return StageOutput(stage_name="capture", success=True, data={"captured": True})

    router_output = StageOutput(stage_name="router", success=True, data={"from": "router"})
    stages = [
        FakeStage("router", router_output),
        CapturingStage(),
    ]
    await _collect_events(PipelineOrchestrator(stages))

    assert len(received_data) == 1
    assert received_data[0] == {"from": "router"}


class HangingStage(Stage):
    def __init__(self) -> None:
        self.stopped = False

    @property
    def name(self) -> str:
        return "router"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        if on_progress:
            on_progress(PipelineEvent(event_type="stage_progress", stage=self.name, message="중"))
        try:
            await asyncio.sleep(60)
        finally:
            self.stopped = True
        raise AssertionError("여기까지 오면 안 된다")


async def test_stage_timeout_stops_the_stage(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "router_timeout", 0.05)
    stage = HangingStage()
    events = await _collect_events(PipelineOrchestrator([stage]))

    assert [e.event_type for e in events] == ["stage_start", "stage_progress", "stage_error"]
    assert "0.05초 동안 진행이 없어" in events[-1].message
    assert stage.stopped


async def test_saved_stage_timeout_scales_every_stage(monkeypatch: pytest.MonkeyPatch) -> None:
    """기준 시간을 두 배로 늘리면 짧은 스테이지와 긴 스테이지가 모두 두 배가 된다."""
    monkeypatch.setattr(settings, "stage_timeout", 600)
    monkeypatch.setattr(settings, "router_timeout", 0.05)
    events = await _collect_events(PipelineOrchestrator([HangingStage()], stage_timeout=1200))
    assert "0.1초 동안 진행이 없어" in events[-1].message


async def test_options_reach_every_stage() -> None:
    seen: list[StageInput] = []

    class SpyStage(FakeStage):
        async def execute(
            self, stage_input: StageInput, on_progress: ProgressCallback | None = None
        ) -> StageOutput:
            seen.append(stage_input)
            return self._output

    chosen = replace(STAGE_INPUT, format_id="tutorial", format_selected=True, length="long")
    stages: list[Stage] = [
        SpyStage(name, StageOutput(stage_name=name, success=True, data={"from": name}))
        for name in ("router", "researcher")
    ]
    async for _ in PipelineOrchestrator(stages).execute(
        _mock_pipeline_run(), chosen, session=_mock_session()
    ):
        pass
    # 남은 시간은 스테이지마다 다르다.
    assert [replace(stage_input, time_limit=None) for stage_input in seen] == [
        chosen,
        replace(chosen, data={"from": "router"}),
    ]


async def test_closing_the_event_stream_stops_the_stage() -> None:
    stage = HangingStage()
    stream = PipelineOrchestrator([stage]).execute(
        _mock_pipeline_run(), STAGE_INPUT, session=_mock_session()
    )
    async for event in stream:
        if event.event_type == "stage_progress":
            break
    await stream.aclose()
    await asyncio.sleep(0)
    assert stage.stopped


async def test_stages_run_back_to_back_without_polling() -> None:
    done = StageOutput(stage_name="router", success=True)
    started = time.perf_counter()
    await _collect_events(PipelineOrchestrator([FakeStage("router", done) for _ in range(5)]))
    assert time.perf_counter() - started < 0.4
