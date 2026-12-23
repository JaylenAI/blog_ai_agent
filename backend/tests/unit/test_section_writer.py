from dataclasses import dataclass
from pathlib import Path
from unittest.mock import AsyncMock

import pytest

from app.claude.errors import ClaudeTimeoutError
from app.claude.prompts.generator import GeneratorPrompt
from app.formats import get_format_registry
from app.pipeline.stages.section_writer import (
    MAX_SECTION_RETRIES,
    MIN_SECTION_CHARS,
    SectionWriter,
)
from app.utils.drafts import Drafts
from app.utils.file_manager import FileManager
from app.utils.markdown import reading_length


@dataclass(frozen=True)
class MockClaudeResponse:
    text: str
    session_id: str = ""
    cost_usd: float = 0.0


VALID_SECTION_TEXT = "A" * (MIN_SECTION_CHARS + 50)

SPEC = get_format_registry().get("concept")
SECTION_KWARGS = {
    "topic": "AI란 무엇인가?",
    "title": "AI의 기초",
    "section": {"heading": "1. 들어가며", "key_points": ["AI 정의"]},
    "section_number": 1,
    "total_sections": 3,
    "previous_sections": [],
    "references": "참고자료 없음",
    "seo_keywords": "AI, 인공지능",
    "format_spec": SPEC,
    "plan": SPEC.plan(),
    "full_outline": "## 1. 들어가며\n  - AI 정의",
}


@pytest.fixture
def drafts(tmp_path: Path) -> Drafts:
    return Drafts(FileManager(tmp_path), "a")


def _make_writer(
    responses: list[str] | None = None,
    error: Exception | None = None,
) -> tuple[SectionWriter, AsyncMock]:
    mock_claude = AsyncMock()
    mock_prompt = AsyncMock()
    mock_prompt.render_section = lambda **kwargs: f"prompt for {kwargs.get('section_heading')}"

    if error:
        mock_claude.run.side_effect = error
    elif responses:
        mock_claude.run.side_effect = [
            MockClaudeResponse(text=r) for r in responses
        ]
    else:
        mock_claude.run.return_value = MockClaudeResponse(text=VALID_SECTION_TEXT)

    return SectionWriter(mock_claude, mock_prompt), mock_claude


async def test_successful_write(drafts: Drafts) -> None:
    writer, mock_claude = _make_writer()
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is True
    assert result.heading == "1. 들어가며"
    assert result.section_number == 1
    assert result.char_count == reading_length(VALID_SECTION_TEXT)
    assert result.retry_count == 0
    mock_claude.run.assert_called_once()


async def test_retry_on_short_content(drafts: Drafts) -> None:
    short = "짧은 내용"
    writer, mock_claude = _make_writer(
        responses=[short, short, VALID_SECTION_TEXT]
    )
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is True
    assert result.retry_count == 2
    assert mock_claude.run.call_count == 3


async def test_fail_after_max_retries_short(drafts: Drafts) -> None:
    short = "짧음"
    writer, mock_claude = _make_writer(
        responses=[short] * (MAX_SECTION_RETRIES + 1)
    )
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is False
    assert "너무 짧습니다" in result.error
    assert result.retry_count == MAX_SECTION_RETRIES + 1


async def test_runtime_error_fails_immediately(drafts: Drafts) -> None:
    writer, mock_claude = _make_writer(error=RuntimeError("CLI timeout"))
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is False
    assert "CLI timeout" in result.error
    mock_claude.run.assert_called_once()


async def test_timeout_error_fails_immediately(drafts: Drafts) -> None:
    writer, mock_claude = _make_writer(error=ClaudeTimeoutError("timed out"))
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is False
    assert "timed out" in result.error
    mock_claude.run.assert_called_once()


async def test_content_is_stripped(drafts: Drafts) -> None:
    padded = f"  \n{VALID_SECTION_TEXT}\n  "
    writer, _ = _make_writer(responses=[padded])
    result = await writer.write_section(**SECTION_KWARGS, drafts=drafts)

    assert result.success is True
    assert result.content == VALID_SECTION_TEXT


async def test_heading_from_section_dict(drafts: Drafts) -> None:
    writer, _ = _make_writer()
    kwargs = {**SECTION_KWARGS, "section": {"heading": "커스텀 제목"}}
    result = await writer.write_section(**kwargs, drafts=drafts)

    assert result.heading == "커스텀 제목"


async def test_heading_fallback_no_heading(drafts: Drafts) -> None:
    writer, _ = _make_writer()
    kwargs = {**SECTION_KWARGS, "section": {"key_points": ["포인트"]}}
    result = await writer.write_section(**kwargs, drafts=drafts)

    assert result.heading == "섹션 1"


async def test_same_request_is_not_sent_twice(drafts: Drafts) -> None:
    writer, mock_claude = _make_writer()
    first = await writer.write_section(**SECTION_KWARGS, drafts=drafts)
    second = await writer.write_section(**SECTION_KWARGS, drafts=drafts)
    assert (first.reused, second.reused) == (False, True)
    assert second.content == first.content
    mock_claude.run.assert_called_once()

    changed = {**SECTION_KWARGS, "section": {"heading": "바뀐 제목"}}
    assert (await writer.write_section(**changed, drafts=drafts)).reused is False


async def test_short_answer_is_not_kept(drafts: Drafts) -> None:
    writer, mock_claude = _make_writer(responses=["짧음"] * (MAX_SECTION_RETRIES + 1))
    await writer.write_section(**SECTION_KWARGS, drafts=drafts)
    assert drafts.find("prompt for 1. 들어가며") is None


@pytest.mark.parametrize(
    ("planned", "length"),
    [(900, "약 900자"), (None, "2,000~2,666자"), ("많이", "2,000~2,666자")],
)
async def test_section_follows_the_length_approved_in_the_outline(
    drafts: Drafts, planned: object, length: str
) -> None:
    _, mock_claude = _make_writer()
    section = {**SECTION_KWARGS["section"], "estimated_words": planned}
    writer = SectionWriter(mock_claude, GeneratorPrompt())
    await writer.write_section(**{**SECTION_KWARGS, "section": section}, drafts=drafts)
    assert f"이 섹션 분량: {length}" in mock_claude.run.call_args.args[0]


async def test_code_from_far_sections_is_still_shown(drafts: Drafts) -> None:
    _, mock_claude = _make_writer()
    first = "## 1. 설정\n\n먼 설명\n\n```bash\nAPI_URL=http://localhost\n```"
    writer = SectionWriter(mock_claude, GeneratorPrompt())
    previous = [first, "## 2. 가", "## 3. 나", "## 4. 다"]
    await writer.write_section(**{**SECTION_KWARGS, "previous_sections": previous}, drafts=drafts)
    prompt = mock_claude.run.call_args.args[0]
    assert "API_URL=http://localhost" in prompt
    assert "먼 설명" not in prompt
