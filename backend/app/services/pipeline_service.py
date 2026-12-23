from __future__ import annotations

from collections.abc import AsyncGenerator, Sequence
from contextlib import aclosing

from sqlalchemy.ext.asyncio import AsyncSession

from app.claude.client import ClaudeClient
from app.config import settings
from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.db.repositories.validation_repo import ValidationRepository
from app.db.repositories.webhook_repo import WebhookRepository
from app.exceptions import InvalidStateError, NotFoundError
from app.formats import get_format_registry
from app.formats.registry import DEFAULT_FORMAT
from app.models.article import Article, ArticleLength, ArticleStatus
from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus
from app.models.validation import Validation, ValidationCategory
from app.models.webhook import WebhookEvent
from app.pipeline.base import PipelineEvent, Stage, StageInput
from app.pipeline.gates.gate_one import GateOneStage
from app.pipeline.gates.gate_two import GateTwoStage
from app.pipeline.orchestrator import PipelineOrchestrator
from app.pipeline.stages.s1_router import RouterStage
from app.pipeline.stages.s2_researcher import ResearcherStage
from app.pipeline.stages.s3_outliner import OutlinerStage
from app.pipeline.stages.s4_generator import GeneratorStage
from app.pipeline.stages.s5_validator import ValidatorStage
from app.pipeline.stages.s6_publisher import PublisherStage
from app.services.user_settings import UserSettings
from app.services.webhook_service import WebhookService
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger
from app.utils.text import count_characters

logger = get_logger(__name__)

# 실행이 멈추거나 끝나는 이벤트. 이때 글 정보를 파일에서 다시 읽고 웹훅으로 알린다.
_SETTLING_EVENTS = {
    "gate_pending": WebhookEvent.GATE_PENDING,
    "stage_error": WebhookEvent.PIPELINE_ERROR,
    "pipeline_complete": WebhookEvent.PIPELINE_COMPLETE,
}


class PipelineService:
    def __init__(
        self,
        session: AsyncSession,
        claude: ClaudeClient,
        file_manager: FileManager,
        user_settings: UserSettings | None = None,
    ) -> None:
        self._session = session
        self._user_settings = user_settings or UserSettings()
        self._claude = claude
        self._fm = file_manager
        self._article_repo = ArticleRepository(session)
        self._pipeline_repo = PipelineRepository(session)
        self._validation_repo = ValidationRepository(session)
        self._webhooks = WebhookService(WebhookRepository(session))

    async def start_pipeline(
        self,
        article_id: int,
        *,
        auto_gate_one: bool = False,
        format_id: str | None = None,
        length: ArticleLength | None = None,
    ) -> AsyncGenerator[PipelineEvent, None]:
        article = await self._article_repo.find_by_id(article_id)
        if not article:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="init",
                message=f"Article {article_id} not found",
            )
            return

        # 검수 뒤에 이어 갈 때와 다시 시도할 때도 같은 조건으로 써야 하므로 글에 남긴다.
        format_selected = format_id is not None or article.format_id != DEFAULT_FORMAT
        article.format_id = format_id or article.format_id
        article.length = length or article.length

        pipeline_run = PipelineRun(
            article_id=article.id,
            auto_gate_one=auto_gate_one,
            format_selected=format_selected,
        )
        pipeline_run = await self._pipeline_repo.create(pipeline_run)

        stages = self._build_all_stages(auto_gate_one=auto_gate_one)
        async for event in self._run_stages(stages, pipeline_run, article):
            yield event

    async def resume_pipeline(
        self, run_id: int
    ) -> AsyncGenerator[PipelineEvent, None]:
        run = await self._pipeline_repo.find_by_id(run_id)
        if not run:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="resume",
                message="파이프라인 실행을 찾을 수 없습니다",
            )
            return

        if run.status != PipelineStatus.PAUSED:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="resume",
                message="파이프라인이 대기 상태가 아닙니다",
            )
            return

        article = await self._article_repo.find_by_id(run.article_id)
        if not article:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="resume",
                message="아티클을 찾을 수 없습니다",
            )
            return

        remaining = self._get_remaining_stages(run.current_stage)
        if not remaining:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="resume",
                message="재개할 스테이지가 없습니다",
            )
            return

        async for event in self._run_stages(remaining, run, article):
            yield event

    async def reject_pipeline(self, run_id: int, *, feedback: str = "") -> None:
        run = await self._pipeline_repo.find_by_id(run_id)
        if not run:
            raise NotFoundError("파이프라인 실행을 찾을 수 없습니다")
        if run.status != PipelineStatus.PAUSED:
            raise InvalidStateError("파이프라인이 대기 상태가 아닙니다")
        run.status = PipelineStatus.CANCELLED
        if feedback:
            run.error_message = f"[피드백] {feedback}"
        await self._session.commit()

    async def reject_and_revise(
        self, run_id: int, *, feedback: str = ""
    ) -> AsyncGenerator[PipelineEvent, None]:
        run = await self._pipeline_repo.find_by_id(run_id)
        if not run:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="revise",
                message="파이프라인 실행을 찾을 수 없습니다",
            )
            return

        if run.status != PipelineStatus.PAUSED:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="revise",
                message="파이프라인이 대기 상태가 아닙니다",
            )
            return

        article = await self._article_repo.find_by_id(run.article_id)
        if not article:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="revise",
                message="아티클을 찾을 수 없습니다",
            )
            return

        run.status = PipelineStatus.CANCELLED
        run.error_message = f"[수정 요청] {feedback}" if feedback else "[수정 요청]"
        await self._session.commit()

        if feedback:
            self._fm.write_text(
                article.slug, "gate1_feedback.txt", feedback
            )

        new_run = PipelineRun(article_id=article.id)
        new_run = await self._pipeline_repo.create(new_run)

        stages: list[Stage] = [
            OutlinerStage(self._claude, self._fm),
            GateOneStage(),
        ]
        async for event in self._run_stages(stages, new_run, article):
            yield event

    async def cancel_run(self, run_id: int) -> None:
        run = await self._pipeline_repo.find_by_id(run_id)
        if not run:
            raise NotFoundError("파이프라인 실행을 찾을 수 없습니다")
        if run.status not in (PipelineStatus.RUNNING, PipelineStatus.PAUSED):
            raise InvalidStateError("취소 가능한 상태가 아닙니다")
        run.status = PipelineStatus.CANCELLED
        await self._session.commit()

    async def get_run(self, run_id: int) -> PipelineRun | None:
        return await self._pipeline_repo.find_by_id(run_id)

    async def get_active_run(self) -> PipelineRun | None:
        return await self._pipeline_repo.find_latest_active()

    async def get_all_runs(
        self, *, limit: int = 50, offset: int = 0
    ) -> list[PipelineRun]:
        return await self._pipeline_repo.find_all_runs(limit=limit, offset=offset)

    async def get_runs_for_article(self, article_id: int) -> list[PipelineRun]:
        return await self._pipeline_repo.find_by_article_id(article_id)

    async def retry_pipeline(
        self, run_id: int
    ) -> AsyncGenerator[PipelineEvent, None]:
        run = await self._pipeline_repo.find_by_id(run_id)
        if not run:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="retry",
                message="파이프라인 실행을 찾을 수 없습니다",
            )
            return

        if run.status != PipelineStatus.FAILED:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="retry",
                message="실패 상태의 파이프라인만 재시도할 수 있습니다",
            )
            return

        article = await self._article_repo.find_by_id(run.article_id)
        if not article:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="retry",
                message="아티클을 찾을 수 없습니다",
            )
            return

        previous_retries = await self._pipeline_repo.count_retries(article.id)
        if previous_retries >= settings.max_retry_count:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="retry",
                message=f"최대 재시도 횟수({settings.max_retry_count})를 초과했습니다",
            )
            return

        new_run = PipelineRun(
            article_id=article.id,
            retry_count=previous_retries + 1,
            auto_gate_one=run.auto_gate_one,
            format_selected=run.format_selected,
        )
        new_run = await self._pipeline_repo.create(new_run)

        stages = self._build_all_stages(auto_gate_one=new_run.auto_gate_one)
        async for event in self._run_stages(stages, new_run, article):
            yield event

    async def validate_only(
        self, article_id: int
    ) -> AsyncGenerator[PipelineEvent, None]:
        article = await self._article_repo.find_by_id(article_id)
        if not article:
            yield PipelineEvent(
                event_type="pipeline_error",
                stage="validate",
                message="아티클을 찾을 수 없습니다",
            )
            return

        pipeline_run = PipelineRun(article_id=article.id)
        pipeline_run = await self._pipeline_repo.create(pipeline_run)

        stages: list[Stage] = [ValidatorStage(self._claude, self._fm)]
        async for event in self._run_stages(stages, pipeline_run, article):
            yield event

    async def _run_stages(
        self,
        stages: list[Stage],
        run: PipelineRun,
        article: Article,
    ) -> AsyncGenerator[PipelineEvent, None]:
        """스테이지를 실행하면서 결과를 DB 에 반영한다.

        이벤트를 내보내기 «전에» 저장한다. 화면은 이벤트를 받자마자 다시 조회한다.
        """
        orchestrator = PipelineOrchestrator(
            stages, stage_timeout=self._user_settings.general.stage_timeout
        )
        stage_input = StageInput(
            article_id=article.id,
            slug=article.slug,
            topic=article.topic,
            title=article.title,
            format_id=article.format_id,
            format_selected=run.format_selected,
            length=article.length,
        )
        execution = orchestrator.execute(run, stage_input, session=self._session)
        async with aclosing(execution) as events:
            async for event in events:
                if event.event_type == "stage_complete" and event.stage == PipelineStage.VALIDATOR:
                    await self._save_validations(run.id, event.data.get("validations", []))
                if event.event_type in _SETTLING_EVENTS:
                    await self._persist_metadata(article)
                    await self._announce(event, run)
                yield event

    async def _announce(self, event: PipelineEvent, run: PipelineRun) -> None:
        payload: dict[str, object] = {"run_id": run.id, "article_id": run.article_id}
        if event.event_type == "pipeline_complete":
            payload["duration_seconds"] = run.duration_seconds
        else:
            payload["stage"] = event.stage
        if event.event_type == "stage_error":
            payload["error"] = event.message
        await self._webhooks.announce(_SETTLING_EVENTS[event.event_type], payload)

    async def get_article_validations(self, article_id: int) -> Sequence[Validation]:
        if await self._article_repo.find_by_id(article_id) is None:
            raise NotFoundError("글을 찾을 수 없습니다")
        return await self._validation_repo.find_latest_for_article(article_id)

    async def get_validations(
        self, run_id: int
    ) -> Sequence[Validation]:
        return await self._validation_repo.find_by_pipeline_run(run_id)

    def _build_all_stages(self, *, auto_gate_one: bool = False) -> list[Stage]:
        return [
            RouterStage(self._claude, self._fm),
            ResearcherStage(self._claude, self._fm),
            OutlinerStage(self._claude, self._fm),
            GateOneStage(auto_approve=auto_gate_one),
            *self._stages_after_outline(),
        ]

    def _stages_after_outline(self) -> list[Stage]:
        return [
            GeneratorStage(self._claude, self._fm, self._user_settings),
            ValidatorStage(self._claude, self._fm),
            GateTwoStage(),
            PublisherStage(self._fm, self._user_settings),
        ]

    def _get_remaining_stages(self, current_stage: PipelineStage) -> list[Stage]:
        if current_stage == PipelineStage.GATE_ONE:
            return self._stages_after_outline()
        if current_stage == PipelineStage.GATE_TWO:
            return [PublisherStage(self._fm, self._user_settings)]
        return []

    async def _persist_metadata(self, article: Article) -> None:
        from datetime import UTC, datetime

        meta = self._fm.read_json(article.slug, "meta.json")
        if isinstance(meta, dict):
            tags = meta.get("seo_keywords", [])
            if isinstance(tags, list):
                article.tags = tags[:20]
            category = meta.get("category", "")
            if category and not article.category:
                article.category = category
            if meta.get("format_id") in get_format_registry().format_ids:
                article.format_id = meta["format_id"]
            title = meta.get("title", "")
            if title and article.title == article.topic:
                article.title = title
            published_url = meta.get("published_url", "")
            if published_url and published_url != article.published_url:
                article.published_url = published_url
                article.published_at = datetime.now(UTC)
                article.status = ArticleStatus.PUBLISHED

        refs = self._fm.read_json(article.slug, "references.json")
        if isinstance(refs, list):
            article.reference_count = len(refs)

        outline = self._fm.read_json(article.slug, "outline.json")
        if isinstance(outline, dict):
            sections = outline.get("outline", [])
            if isinstance(sections, list):
                article.section_count = len(sections)

        content = self._fm.read_text(article.slug, "final.md")
        if content:
            article.word_count = count_characters(content)

        images = self._fm.list_images(article.slug)
        article.image_count = len(images)

        thumb = self._fm.images_dir(article.slug) / "thumbnail.png"
        if thumb.exists():
            article.thumbnail_path = f"{article.slug}/images/thumbnail.png"

        await self._session.commit()

    async def _save_validations(self, run_id: int, items: list[dict]) -> None:
        rows = [
            Validation(
                pipeline_run_id=run_id,
                category=ValidationCategory(item["category"]),
                item=item["item"],
                passed=item["passed"],
                score=item["score"],
                message=item["message"],
            )
            for item in items
        ]
        await self._validation_repo.replace_for_run(run_id, rows)
        await self._session.commit()
