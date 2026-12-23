import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

from app.pipeline.base import StageInput
from app.pipeline.stages.s6_publisher import PublisherStage
from app.schemas.settings import ObsidianSettings
from app.services.obsidian_service import format_obsidian_note as _format_obsidian_note
from app.services.user_settings import UserSettings

MOCK_CONTENT = "# AI란 무엇인가?\n\n## 1. 들어가며\n\n본문입니다."

MOCK_META = {
    "title": "AI란 무엇인가?",
    "category": "AI/ML",
    "seo_keywords": ["AI", "인공지능"],
}


def _make_stage(
    content: str | None = None,
    meta: dict | None = None,
    vault_path: str = "",
    auto_save: bool = True,
) -> tuple[PublisherStage, MagicMock]:
    mock_fm = MagicMock()

    def read_text_effect(slug: str, filename: str) -> str | None:
        if filename == "final.md":
            return MOCK_CONTENT if content is None else content
        return None

    def read_json_effect(slug: str, filename: str) -> dict | list | None:
        if filename == "meta.json":
            return meta if meta is not None else MOCK_META
        return None

    mock_fm.read_text.side_effect = read_text_effect
    mock_fm.read_json.side_effect = read_json_effect
    mock_fm.list_images.return_value = []
    mock_fm.article_dir.return_value = Path("/tmp/test-slug")
    mock_fm.write_text.return_value = Path("/tmp/test-slug/tistory.html")

    user_settings = UserSettings()
    user_settings.save(ObsidianSettings(vault_path=vault_path, auto_save=auto_save))
    return PublisherStage(mock_fm, user_settings), mock_fm


def _make_input() -> StageInput:
    return StageInput(
        article_id=1,
        slug="ai란-무엇인가",
        topic="AI란 무엇인가?",
    )


async def test_publisher_name() -> None:
    stage, _ = _make_stage()
    assert stage.name == "publisher"


@patch("app.pipeline.stages.s6_publisher.render_diagrams", return_value=0)
async def test_publisher_success_no_vault(mock_render: MagicMock) -> None:
    stage, mock_fm = _make_stage()
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.data["obsidian_saved"] is False
    assert result.data["tistory_ready"] is True
    assert "content_path" in result.data
    assert "html_path" in result.data
    mock_fm.write_text.assert_called()


async def test_publisher_no_final_md() -> None:
    stage, _ = _make_stage()
    stage._fm.read_text.side_effect = lambda s, f: None

    result = await stage.execute(_make_input())

    assert result.success is False
    assert result.error == "발행할 본문이 없습니다"


@patch("app.pipeline.stages.s6_publisher.render_diagrams", return_value=0)
async def test_publisher_saves_to_obsidian(mock_render: MagicMock) -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        stage, _ = _make_stage(vault_path=tmpdir)
        result = await stage.execute(_make_input())

        assert result.success is True
        assert result.data["obsidian_saved"] is True

        saved_file = Path(tmpdir) / "AI란 무엇인가.md"
        assert saved_file.exists()

        content = saved_file.read_text(encoding="utf-8")
        assert "tags:" in content
        assert "blog/published" in content
        assert "AI란 무엇인가?" in content


@patch("app.pipeline.stages.s6_publisher.render_diagrams", return_value=0)
async def test_publisher_respects_auto_save_off(mock_render: MagicMock, tmp_path: Path) -> None:
    stage, _ = _make_stage(vault_path=str(tmp_path), auto_save=False)
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.data["obsidian_saved"] is False
    assert list(tmp_path.glob("*.md")) == []


@patch("app.pipeline.stages.s6_publisher.render_diagrams", return_value=0)
async def test_publisher_obsidian_nonexistent_vault(mock_render: MagicMock) -> None:
    stage, _ = _make_stage(vault_path="/nonexistent/path/vault")
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.data["obsidian_saved"] is False
    assert "/nonexistent/path/vault" in result.data["obsidian_error"]


@patch(
    "app.pipeline.stages.s6_publisher.render_diagrams",
    return_value=1,
)
async def test_publisher_renders_diagrams(mock_render: MagicMock) -> None:
    stage, _ = _make_stage()
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.data["diagrams_rendered"] == 1


@patch("app.pipeline.stages.s6_publisher.render_diagrams", return_value=0)
async def test_publisher_generates_html(mock_render: MagicMock) -> None:
    stage, mock_fm = _make_stage()
    result = await stage.execute(_make_input())

    assert result.success is True
    write_calls = mock_fm.write_text.call_args_list
    html_call = [c for c in write_calls if "tistory.html" in str(c)]
    assert len(html_call) == 1


def test_format_obsidian_note() -> None:
    result = _format_obsidian_note("# 제목\n\n본문", MOCK_META, ["blog/published"])

    assert "---" in result
    assert "blog/published" in result
    assert "category/ai-ml" in result
    assert "keyword/AI" in result
    assert "keyword/인공지능" in result
    assert 'title: "AI란 무엇인가?"' in result
    assert "# 제목\n\n본문" in result


def test_format_obsidian_note_empty_meta() -> None:
    result = _format_obsidian_note("본문", {}, ["blog/published"])

    assert "---" in result
    assert "category/uncategorized" in result
    assert "본문" in result
