from app.pipeline.base import ProgressCallback, Stage, StageInput, StageOutput
from app.utils.file_manager import OUTLINE_FILE, FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)


class GateOneStage(Stage):
    def __init__(self, file_manager: FileManager, *, auto_approve: bool = False) -> None:
        self._fm = file_manager
        self._auto_approve = auto_approve

    @property
    def name(self) -> str:
        return "gate_one"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        # 이 자리에서 다시 이어 갈 때는 앞 스테이지의 결과가 파일에만 있다.
        data = stage_input.data or self._fm.read_object(stage_input.slug, OUTLINE_FILE)
        if self._auto_approve:
            logger.info("Gate 1 자동 승인 (auto_gate_one=True)")
            return StageOutput(stage_name=self.name, success=True, data=dict(data))

        logger.info("Gate 1 사용자 검수 대기")
        return StageOutput(
            stage_name=self.name, success=True, data={**data, "gate_pending": True}
        )
