from app.images.mermaid_renderer import render_diagrams
from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.services.obsidian_service import ObsidianService
from app.services.publish_service import CONTENT_FILE, EXPORT_FILE, PublishService
from app.services.user_settings import UserSettings
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)


class PublisherStage(Stage):
    def __init__(
        self,
        file_manager: FileManager,
        user_settings: UserSettings | None = None,
    ) -> None:
        self._fm = file_manager
        self._user_settings = user_settings or UserSettings()
        self._publish = PublishService(file_manager, self._user_settings)

    @property
    def name(self) -> str:
        return "publisher"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: "ProgressCallback | None" = None,
    ) -> StageOutput:
        if not self._fm.read_text(stage_input.slug, CONTENT_FILE):
            return StageOutput(
                stage_name=self.name,
                success=False,
                error="final.md를 찾을 수 없습니다",
            )

        rendered_count = 0
        try:
            rendered_count = await render_diagrams(
                self._publish.diagrams(stage_input.slug),
                self._fm.drawings_dir(stage_input.slug),
            )
        except Exception as e:
            logger.error("다이어그램 렌더링 실패: %s", e)
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"다이어그램 렌더링 실패: {e}",
            )

        try:
            self._publish.export_html(stage_input.slug)
        except Exception as e:
            logger.error("Tistory HTML 변환 실패: %s", e)
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"Tistory HTML 변환 실패: {e}",
            )

        obsidian_saved = False
        obsidian = self._user_settings.obsidian
        try:
            if obsidian.auto_save:
                result = ObsidianService(self._fm, obsidian).save_article(stage_input.slug)
                obsidian_saved = result.get("success", False)
        except Exception as e:
            logger.error("Obsidian 저장 실패: %s", e)
            return StageOutput(
                stage_name=self.name,
                success=False,
                error=f"Obsidian 저장 실패: {e}",
            )

        logger.info(
            "Publisher 완료: obsidian=%s, diagrams=%d, html=생성됨",
            obsidian_saved,
            rendered_count,
        )

        return StageOutput(
            stage_name=self.name,
            success=True,
            data={
                "obsidian_saved": obsidian_saved,
                "tistory_ready": True,
                "html_path": f"{stage_input.slug}/{EXPORT_FILE}",
                "content_path": f"{stage_input.slug}/{CONTENT_FILE}",
                "diagrams_rendered": rendered_count,
            },
        )
