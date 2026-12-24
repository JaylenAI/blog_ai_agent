from app.claude.client import ClaudeClient
from app.claude.prompts.router import RouterPrompt
from app.formats import get_format_registry
from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.utils.file_manager import META_FILE, FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)

REQUIRED_FIELDS = ["slug", "title", "category", "search_queries", "seo_keywords"]


class RouterStage(Stage):
    def __init__(self, claude: ClaudeClient, file_manager: FileManager) -> None:
        self._claude = claude
        self._fm = file_manager
        self._prompt = RouterPrompt()

    @property
    def name(self) -> str:
        return "router"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: "ProgressCallback | None" = None,
    ) -> StageOutput:
        registry = get_format_registry()

        selected = stage_input.format_selected
        format_spec = registry.get(stage_input.format_id) if selected else None
        all_formats = None if selected else registry.list_all()

        prompt_text = self._prompt.render(
            topic=stage_input.topic,
            format_spec=format_spec,
            all_formats=all_formats,
        )

        try:
            result = await self._claude.run_json(prompt_text)
        except (RuntimeError, ValueError) as e:
            logger.error("Router Claude 응답 실패: %s", e)
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"주제를 분석하지 못했습니다. {e}",
            )

        missing = [f for f in REQUIRED_FIELDS if f not in result]
        if missing:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"Router 응답에 필수 필드 누락: {missing}",
            )

        recommended = result.get("recommended_format", stage_input.format_id)
        if selected or recommended not in registry.format_ids:
            recommended = stage_input.format_id

        meta = {
            "slug": result["slug"],
            "title": result["title"],
            "topic": stage_input.topic,
            "category": result["category"],
            "format_id": recommended,
            "target_audience": result.get("target_audience", "intermediate"),
            "search_queries": result["search_queries"],
            "seo_keywords": result["seo_keywords"],
            "estimated_sections": result.get("estimated_sections", 7),
        }
        self._fm.write_json(stage_input.slug, META_FILE, meta)

        logger.info(
            "Router 완료: slug=%s, title=%s, format=%s",
            result["slug"],
            result["title"],
            recommended,
        )

        return StageOutput(stage_name=self.name, success=True, data=result)
