from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.utils.file_manager import CRITIQUE_FILE, FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)


class GateTwoStage(Stage):
    def __init__(self, file_manager: FileManager) -> None:
        self._fm = file_manager

    @property
    def name(self) -> str:
        return "gate_two"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        # 이 자리에서 다시 이어 갈 때는 앞 스테이지의 결과가 파일에만 있다.
        data = stage_input.data or self._fm.read_json(stage_input.slug, CRITIQUE_FILE) or {}
        logger.info("Gate 2 최종 검수 대기 (자동 통과 불가)")
        return StageOutput(
            stage_name=self.name, success=True, data={**data, "gate_pending": True}
        )
