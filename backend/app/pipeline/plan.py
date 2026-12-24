"""실행이 거칠 스테이지의 순서. 어디서든 이어서 할 수 있게 시작 자리만 받아 나머지를 만든다."""

from collections.abc import Callable

from app.claude.client import ClaudeClient
from app.models.pipeline_run import PipelineRun, PipelineStage, RunKind
from app.pipeline.base import Stage
from app.pipeline.gates.gate_one import GateOneStage
from app.pipeline.gates.gate_two import GateTwoStage
from app.pipeline.rewriter import ArticleRewriter
from app.pipeline.stages.s1_router import RouterStage
from app.pipeline.stages.s2_researcher import ResearcherStage
from app.pipeline.stages.s3_outliner import OutlinerStage
from app.pipeline.stages.s4_generator import GeneratorStage
from app.pipeline.stages.s5_validator import ValidatorStage
from app.pipeline.stages.s6_publisher import PublisherStage
from app.services.user_settings import UserSettings
from app.utils.file_manager import FileManager

STAGE_ORDER = tuple(PipelineStage)
_FIRST_STAGE = {
    RunKind.ARTICLE: PipelineStage.ROUTER,
    RunKind.VALIDATION: PipelineStage.VALIDATOR,
}


def first_stage(kind: RunKind) -> PipelineStage:
    return _FIRST_STAGE[kind]


def stage_after(stage: PipelineStage) -> PipelineStage:
    return STAGE_ORDER[STAGE_ORDER.index(stage) + 1]


def writes_with_claude(run: PipelineRun) -> bool:
    """글을 쓰는 실행인지. 발행 준비와 재검증은 짧아서 다른 글의 차례를 기다리지 않는다."""
    return run.kind == RunKind.ARTICLE and run.current_stage != PipelineStage.PUBLISHER


def build_stages(
    run: PipelineRun, claude: ClaudeClient, files: FileManager, options: UserSettings
) -> list[Stage]:
    """run.current_stage 부터 끝까지의 스테이지."""
    factories: dict[PipelineStage, Callable[[], Stage]] = {
        PipelineStage.ROUTER: lambda: RouterStage(claude, files),
        PipelineStage.RESEARCHER: lambda: ResearcherStage(claude, files),
        PipelineStage.OUTLINER: lambda: OutlinerStage(claude, files),
        PipelineStage.GATE_ONE: lambda: GateOneStage(files, auto_approve=run.auto_gate_one),
        PipelineStage.GENERATOR: lambda: GeneratorStage(claude, files, options),
        PipelineStage.VALIDATOR: lambda: ValidatorStage(
            claude,
            files,
            ArticleRewriter(claude, options.persona),
            max_rewrites=options.general.max_rewrites,
        ),
        PipelineStage.GATE_TWO: lambda: GateTwoStage(files),
        PipelineStage.PUBLISHER: lambda: PublisherStage(files, options),
    }
    if run.kind == RunKind.VALIDATION:
        # 사람이 고친 본문을 다시 재는 것이다. 점수가 낮아도 손대지 않는다.
        return [ValidatorStage(claude, files)]
    remaining = STAGE_ORDER[STAGE_ORDER.index(run.current_stage) :]
    return [factories[stage]() for stage in remaining]
