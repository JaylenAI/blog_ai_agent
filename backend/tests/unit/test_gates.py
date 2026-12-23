from pathlib import Path

import pytest

from app.pipeline.base import StageInput
from app.pipeline.gates.gate_one import GateOneStage
from app.pipeline.gates.gate_two import GateTwoStage
from app.utils.file_manager import FileManager

OUTLINE = {"outline": [{"section_number": 1, "heading": "들어가며"}], "total_sections": 1}
CRITIQUE = {"validations": [{"category": "style", "item": "분량", "passed": True}]}


@pytest.fixture
def files(tmp_path: Path) -> FileManager:
    return FileManager(tmp_path)


def _input(data: dict | None = None) -> StageInput:
    return StageInput(article_id=1, slug="a", topic="주제", data=data or {})


async def test_first_gate_waits_and_shows_the_outline(files: FileManager) -> None:
    result = await GateOneStage(files).execute(_input(OUTLINE))
    assert (result.stage_name, result.success) == ("gate_one", True)
    assert result.data == {**OUTLINE, "gate_pending": True}


async def test_first_gate_passes_when_the_user_chose_so(files: FileManager) -> None:
    result = await GateOneStage(files, auto_approve=True).execute(_input(OUTLINE))
    assert result.data == OUTLINE


async def test_second_gate_always_waits(files: FileManager) -> None:
    result = await GateTwoStage(files).execute(_input(CRITIQUE))
    assert (result.stage_name, result.success) == ("gate_two", True)
    assert result.data == {**CRITIQUE, "gate_pending": True}


async def test_resumed_gates_read_what_the_earlier_stage_saved(files: FileManager) -> None:
    files.write_json("a", "outline.json", OUTLINE)
    files.write_json("a", "critique.json", CRITIQUE)
    assert (await GateOneStage(files).execute(_input())).data["outline"] == OUTLINE["outline"]
    second = await GateTwoStage(files).execute(_input())
    assert second.data["validations"] == CRITIQUE["validations"]


async def test_gates_wait_even_if_nothing_was_saved(files: FileManager) -> None:
    for gate in (GateOneStage(files), GateTwoStage(files)):
        assert (await gate.execute(_input())).data == {"gate_pending": True}
