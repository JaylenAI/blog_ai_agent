import asyncio
from pathlib import Path

from app.exceptions import DomainError
from app.images.mermaid_renderer import render_diagrams
from app.images.thumbnail import draw_thumbnail
from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.services.obsidian_service import ObsidianService
from app.services.publish_service import EXPORT_FILE, PublishService
from app.services.user_settings import UserSettings
from app.utils.file_manager import CONTENT_FILE, FileManager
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
                error="발행할 본문이 없습니다",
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

        await self._redraw_thumbnail(stage_input)
        note, obsidian_error = await self._save_note(stage_input)
        logger.info(
            "Publisher 완료: obsidian=%s, diagrams=%d, html=생성됨", note, rendered_count
        )

        return StageOutput(
            stage_name=self.name,
            success=True,
            data={
                "obsidian_saved": note is not None,
                "obsidian_error": obsidian_error,
                "tistory_ready": True,
                "html_path": f"{stage_input.slug}/{EXPORT_FILE}",
                "content_path": f"{stage_input.slug}/{CONTENT_FILE}",
                "diagrams_rendered": rendered_count,
            },
        )

    async def _redraw_thumbnail(self, stage_input: StageInput) -> None:
        """검수하면서 제목이나 분류를 고쳤으면 대표 그림도 맞춘다. 못 그려도 글은 준비됐다."""
        try:
            meta = self._fm.read_json(stage_input.slug, "meta.json")
            await draw_thumbnail(
                self._fm,
                stage_input.slug,
                title=stage_input.title or stage_input.topic,
                category=meta.get("category", "") if isinstance(meta, dict) else "",
                topic=stage_input.topic,
                profile=self._user_settings.profile,
            )
        except OSError as e:
            logger.warning("썸네일을 다시 그리지 못했습니다: %s", e)

    async def _save_note(self, stage_input: StageInput) -> tuple[Path | None, str]:
        """노트를 저장하지 못해도 글은 이미 준비됐다. 이유만 화면에 넘긴다."""
        options = self._user_settings.obsidian
        service = ObsidianService(self._fm, options)
        if not options.auto_save or not service.vault_configured:
            return None, ""
        try:
            return await asyncio.to_thread(
                service.save_article, stage_input.slug, title=stage_input.title
            ), ""
        except (DomainError, OSError) as e:
            logger.error("Obsidian 저장 실패: %s", e)
            return None, str(e)
