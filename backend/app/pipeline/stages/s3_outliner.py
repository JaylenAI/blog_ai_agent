from app.claude.client import ClaudeClient
from app.claude.prompts.outliner import OutlinerPrompt
from app.formats import get_format_registry
from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.brief import keyword_list, reference_list
from app.utils.file_manager import META_FILE, OUTLINE_FILE, REFERENCES_FILE, FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)

REQUIRED_FIELDS = ["outline", "total_sections", "estimated_total_words"]


class OutlinerStage(Stage):
    def __init__(self, claude: ClaudeClient, file_manager: FileManager) -> None:
        self._claude = claude
        self._fm = file_manager
        self._prompt = OutlinerPrompt()

    @property
    def name(self) -> str:
        return "outliner"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: "ProgressCallback | None" = None,
    ) -> StageOutput:
        meta = self._fm.read_object(stage_input.slug, META_FILE)
        references = self._fm.read_rows(stage_input.slug, REFERENCES_FILE)

        format_id = meta.get("format_id", stage_input.format_id)
        registry = get_format_registry()
        format_spec = registry.get(format_id)

        try:
            result = await self._claude.run_json(
                self._prompt.render(
                    topic=stage_input.topic,
                    title=meta.get("title", stage_input.topic),
                    category=meta.get("category", ""),
                    target_audience=meta.get("target_audience", "intermediate"),
                    references=reference_list(references),
                    seo_keywords=keyword_list(meta.get("seo_keywords", [])),
                    format_spec=format_spec,
                    plan=format_spec.plan(stage_input.length),
                    feedback=stage_input.feedback,
                    previous_outline=self._fm.read_object(stage_input.slug, OUTLINE_FILE),
                )
            )
        except (RuntimeError, ValueError) as e:
            logger.error("Outliner Claude 응답 실패: %s", e)
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"아웃라인을 만들지 못했습니다. {e}",
            )

        missing = [f for f in REQUIRED_FIELDS if f not in result]
        if missing:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"Outliner 응답에 필수 필드 누락: {missing}",
            )

        self._fm.write_json(stage_input.slug, OUTLINE_FILE, result)

        logger.info(
            "Outliner 완료: %d개 섹션, 예상 %d자, format=%s",
            result["total_sections"],
            result["estimated_total_words"],
            format_id,
        )

        # 검수 창이 무엇을 반영했는지 함께 보여 준다.
        return StageOutput(
            stage_name=self.name, success=True, data={**result, "feedback": stage_input.feedback}
        )
