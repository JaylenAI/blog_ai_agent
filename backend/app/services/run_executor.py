"""실행 하나를 정해진 자리부터 끝까지 돌리고 결과를 DB 에 남긴다."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import aclosing

from sqlalchemy.ext.asyncio import AsyncSession

from app.claude.client import ClaudeClient
from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.validation_repo import ValidationRepository
from app.db.repositories.webhook_repo import WebhookRepository
from app.exceptions import ArticleNotFoundError
from app.models.article import Article
from app.models.pipeline_run import PipelineRun, PipelineStage, RunKind
from app.models.validation import Validation, ValidationCategory
from app.models.webhook import WebhookEvent
from app.pipeline.base import PipelineEvent, StageInput
from app.pipeline.orchestrator import PipelineOrchestrator
from app.pipeline.plan import build_stages
from app.pipeline.validation_items import CheckItem
from app.services.article_index import ArticleIndex
from app.services.article_metadata import sync_from_files
from app.services.user_settings import UserSettings
from app.services.webhook_service import WebhookService
from app.utils.file_manager import FileManager

# 실행이 멈추거나 끝나는 이벤트. 이때 글 정보를 파일에서 다시 읽고 웹훅으로 알린다.
_SETTLING_EVENTS = {
    "gate_pending": WebhookEvent.GATE_PENDING,
    "stage_error": WebhookEvent.PIPELINE_ERROR,
    "pipeline_complete": WebhookEvent.PIPELINE_COMPLETE,
}


class RunExecutor:
    def __init__(
        self,
        session: AsyncSession,
        claude: ClaudeClient,
        file_manager: FileManager,
        user_settings: UserSettings | None = None,
    ) -> None:
        self._session = session
        self._claude = claude
        self._fm = file_manager
        self._user_settings = user_settings or UserSettings()
        self._index = ArticleIndex(session, file_manager)
        self._validations = ValidationRepository(session)
        self._webhooks = WebhookService(WebhookRepository(session))

    async def execute(self, run: PipelineRun) -> AsyncGenerator[PipelineEvent, None]:
        """이벤트를 내보내기 «전에» 저장한다. 화면은 이벤트를 받자마자 다시 조회한다."""
        article = await ArticleRepository(self._session).find_by_id(run.article_id)
        if article is None:
            raise ArticleNotFoundError

        orchestrator = PipelineOrchestrator(
            build_stages(run, self._claude, self._fm, self._user_settings),
            stage_timeout=self._user_settings.general.stage_timeout,
        )
        stage_input = StageInput(
            article_id=article.id,
            slug=article.slug,
            topic=article.topic,
            title=article.title,
            format_id=article.format_id,
            format_selected=run.format_selected,
            length=article.length,
            feedback=run.feedback,
            feedback_sections=run.feedback_sections,
        )
        stages = orchestrator.execute(run, stage_input, session=self._session)
        async with aclosing(stages) as events:
            async for event in events:
                if event.event_type == "stage_complete" and event.stage == PipelineStage.VALIDATOR:
                    await self._save_validations(run.id, event.data.get("validations", []))
                if event.event_type in _SETTLING_EVENTS:
                    await self._settle(article, run, event)
                yield event

    async def _settle(self, article: Article, run: PipelineRun, event: PipelineEvent) -> None:
        sync_from_files(article, self._fm)
        await self._index.refresh(article)
        await self._session.commit()
        if run.kind != RunKind.ARTICLE:
            return

        payload: dict[str, object] = {"run_id": run.id, "article_id": run.article_id}
        if event.event_type == "pipeline_complete":
            payload["duration_seconds"] = run.duration_seconds
        else:
            payload["stage"] = event.stage
        if event.event_type == "stage_error":
            payload["error"] = event.message
        await self._webhooks.announce(_SETTLING_EVENTS[event.event_type], payload)

    async def _save_validations(self, run_id: int, items: list[CheckItem]) -> None:
        rows = [
            Validation(
                pipeline_run_id=run_id,
                category=ValidationCategory(item["category"]),
                item=item["item"],
                passed=item["passed"],
                score=item["score"],
                message=item["message"],
                sections=item["sections"],
            )
            for item in items
        ]
        await self._validations.replace_for_run(run_id, rows)
        await self._session.commit()
