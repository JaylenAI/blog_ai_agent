import copy
from unittest.mock import AsyncMock, MagicMock

from app.pipeline.base import StageInput
from app.pipeline.stages.s5_validator import ValidatorStage

GOOD_CONTENT = (
    "# AI란 무엇인가?\n\n"
    + "## 1. 들어가며\n\n" + "가" * 500 + "\n\n"
    + "## 2. 기본 개념\n\n" + "나" * 800 + "\n\n"
    + "## 3. 활용 사례\n\n" + "다" * 800 + "\n\n"
    + "## 4. 핵심 기술\n\n" + "라" * 800 + "\n\n"
    + "## 5. 도입 방법\n\n" + "마" * 800 + "\n\n"
    + "## 6. 주의사항\n\n" + "바" * 800 + "\n\n"
    + "## 7. 미래 전망\n\n" + "사" * 800 + "\n\n"
    + "## 8. 마치며\n\n" + "아" * 500 + "\n"
)

MOCK_META = {
    "title": "AI란 무엇인가? — 개발자 가이드",
    "seo_keywords": ["AI", "인공지능", "머신러닝"],
}

MOCK_CLAUDE_VALIDATIONS = {
    "validations": [
        {
            "category": "style",
            "item": "격식체 사용",
            "passed": True,
            "score": 0.95,
            "message": "격식체가 잘 사용됨",
        },
        {
            "category": "aeo",
            "item": "질문-답변 구조",
            "passed": False,
            "score": 0.3,
            "message": "Q&A 구조 부족",
        },
    ]
}


def _make_stage(
    content: str | None = None,
    meta: dict | None = None,
    claude_response: dict | None = None,
    claude_error: Exception | None = None,
) -> tuple[ValidatorStage, AsyncMock, MagicMock]:
    mock_claude = AsyncMock()
    if claude_error:
        mock_claude.run_json.side_effect = claude_error
    else:
        mock_claude.run_json.return_value = (
            claude_response or MOCK_CLAUDE_VALIDATIONS
        )

    mock_fm = MagicMock()

    def read_text_effect(slug: str, filename: str) -> str | None:
        if filename == "final.md":
            return GOOD_CONTENT if content is None else content
        return None

    def read_json_effect(slug: str, filename: str) -> dict | list | None:
        if filename == "meta.json":
            return meta if meta is not None else MOCK_META
        return None

    mock_fm.read_text.side_effect = read_text_effect
    mock_fm.read_json.side_effect = read_json_effect

    return ValidatorStage(mock_claude, mock_fm), mock_claude, mock_fm


def _make_input() -> StageInput:
    return StageInput(
        article_id=1,
        slug="ai란-무엇인가",
        topic="AI란 무엇인가?",
    )


async def test_validator_name() -> None:
    stage, _, _ = _make_stage()
    assert stage.name == "validator"


async def test_validator_success() -> None:
    stage, _, mock_fm = _make_stage()
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.stage_name == "validator"
    assert "validations" in result.data
    assert "summary" in result.data
    assert result.data["summary"]["total"] > 0

    mock_fm.write_json.assert_called_once()


async def test_validator_no_final_md() -> None:
    stage, _, _ = _make_stage(content=None)
    stage._fm.read_text.side_effect = lambda s, f: None

    result = await stage.execute(_make_input())

    assert result.success is False
    assert result.error == "검증할 본문이 없습니다"


async def test_validator_saves_critique_json() -> None:
    stage, _, mock_fm = _make_stage()
    await stage.execute(_make_input())

    call_args = mock_fm.write_json.call_args[0]
    assert call_args[0] == "ai란-무엇인가"
    assert call_args[1] == "critique.json"
    assert "validations" in call_args[2]
    assert "summary" in call_args[2]


async def test_validator_handles_claude_error() -> None:
    """평가를 못 하면 규칙 검사 22개는 살리고, 못 했다는 사실을 항목으로 남긴다."""
    stage, _, _ = _make_stage(claude_error=RuntimeError("CLI fail"))
    result = await stage.execute(_make_input())

    assert result.success is True
    assert result.data["summary"]["total"] == 23
    missing = result.data["validations"][-1]
    assert (missing["item"], missing["passed"]) == ("AI 평가", False)
    assert "CLI fail" in missing["message"]


async def test_validator_combines_rule_and_claude() -> None:
    stage, _, _ = _make_stage()
    result = await stage.execute(_make_input())

    assert result.data["summary"]["total"] == 24


# ──────────────────────────────────────────────
# Oracle 통합 테스트
# ──────────────────────────────────────────────

_MOCK_ORACLE_VALIDATIONS_TEMPLATE = {
    "validations": [
        {
            "category": "style",
            "item": "비유 적절성",
            "passed": True,
            "score": 0.85,
            "message": "비유가 적절함",
        },
        {
            "category": "aeo",
            "item": "정의 품질",
            "passed": False,
            "score": 0.5,
            "message": "정의가 모호함",
        },
    ]
}


def _fresh_oracle_response() -> dict:
    """_run_oracle이 딕셔너리를 mutation하므로 매 호출마다 새 복사본을 반환한다."""
    return copy.deepcopy(_MOCK_ORACLE_VALIDATIONS_TEMPLATE)


def _make_input_with_oracle() -> StageInput:
    return StageInput(
        article_id=1,
        slug="ai란-무엇인가",
        topic="AI란 무엇인가?",
        data={"use_oracle": True},
    )


async def test_validator_calls_oracle_when_use_oracle_flag() -> None:
    """use_oracle=True 플래그가 있으면 oracle이 호출되어 run_json이 2번 호출된다."""
    stage, mock_claude, _ = _make_stage()
    mock_claude.run_json.side_effect = [
        MOCK_CLAUDE_VALIDATIONS,
        _fresh_oracle_response(),
    ]

    result = await stage.execute(_make_input_with_oracle())

    assert result.success is True
    assert mock_claude.run_json.call_count == 2
    assert result.data["oracle_used"] is True


async def test_validator_calls_oracle_for_long_content() -> None:
    """content가 10000자 이상이면 use_oracle 플래그 없이도 oracle이 호출된다."""
    long_content = "가" * 10001
    stage, mock_claude, _ = _make_stage(content=long_content)
    mock_claude.run_json.side_effect = [
        MOCK_CLAUDE_VALIDATIONS,
        _fresh_oracle_response(),
    ]

    result = await stage.execute(_make_input())

    assert result.success is True
    assert mock_claude.run_json.call_count == 2
    assert result.data["oracle_used"] is True


async def test_validator_oracle_items_prefixed() -> None:
    """Oracle 검증 항목에는 '[Oracle]' 접두사가 붙는다."""
    stage, mock_claude, _ = _make_stage()
    mock_claude.run_json.side_effect = [
        MOCK_CLAUDE_VALIDATIONS,
        _fresh_oracle_response(),
    ]

    result = await stage.execute(_make_input_with_oracle())

    oracle_items = [
        v for v in result.data["validations"]
        if v.get("item", "").startswith("[Oracle]")
    ]
    assert len(oracle_items) == 2
    assert oracle_items[0]["item"] == "[Oracle] 비유 적절성"
    assert oracle_items[1]["item"] == "[Oracle] 정의 품질"


async def test_validator_oracle_failure_is_reported() -> None:
    """Oracle 호출이 실패해도 전체 결과는 성공하고, 못 했다는 항목이 하나 남는다."""
    stage, mock_claude, _ = _make_stage()
    mock_claude.run_json.side_effect = [
        MOCK_CLAUDE_VALIDATIONS,
        RuntimeError("Oracle CLI fail"),
    ]

    result = await stage.execute(_make_input_with_oracle())

    assert result.success is True
    assert result.data["oracle_used"] is True
    # rule 22개 + claude validator 2개 + 오라클을 못 돌렸다는 항목 1개
    assert result.data["summary"]["total"] == 25
    missing = result.data["validations"][-1]
    assert (missing["item"], missing["passed"]) == ("오라클 평가", False)


async def test_validator_no_oracle_by_default() -> None:
    """기본 StageInput(use_oracle 없음, 짧은 content)에서는 oracle이 호출되지 않는다."""
    stage, mock_claude, _ = _make_stage()

    result = await stage.execute(_make_input())

    assert result.success is True
    assert mock_claude.run_json.call_count == 1
    assert result.data["oracle_used"] is False
