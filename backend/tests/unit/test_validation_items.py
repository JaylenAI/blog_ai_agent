import pytest

from app.claude.prompts.validator import H2_KEYWORDS_ITEM
from app.config import settings
from app.pipeline.reviewer import Review
from app.pipeline.validation_items import (
    normalize_model_items,
    not_evaluated,
    pass_rate,
    summarize,
)


def _raw(**over: object) -> dict:
    return {"category": "seo", "item": "키워드", "passed": True, "score": 0.9, **over}


def test_keeps_valid_item_and_adds_prefix() -> None:
    items = normalize_model_items(
        [_raw(message="좋음")], section_count=3, prefix="[Oracle] "
    )
    assert items == [
        {
            "category": "seo",
            "item": "[Oracle] 키워드",
            "passed": True,
            "score": 0.9,
            "message": "좋음",
        }
    ]


LIMIT = settings.validation_pass_score


@pytest.mark.parametrize(
    "raw",
    [None, "문자열", {"category": "seo"}, [None, 3, "x"], [_raw(category="기타")], [_raw(item="")]],
)
def test_drops_what_cannot_be_used(raw: object) -> None:
    assert normalize_model_items(raw, section_count=3) == []


@pytest.mark.parametrize(
    ("over", "passed", "score"),
    [
        ({"score": LIMIT}, True, LIMIT),
        ({"score": LIMIT - 0.01}, False, LIMIT - 0.01),
        ({"score": 85}, True, 0.85),
        ({"score": "없음"}, True, 1.0),
        ({"score": None, "passed": "false"}, False, 0.0),
        ({"score": -1}, False, 0.0),
    ],
)
def test_score_and_passed_are_made_consistent(over: dict, passed: bool, score: float) -> None:
    [item] = normalize_model_items([_raw(**over)], section_count=3)
    assert (item["passed"], item["score"]) == (passed, pytest.approx(score))


def test_long_name_fits_the_column() -> None:
    [item] = normalize_model_items([_raw(item="가" * 500)], section_count=3)
    assert len(item["item"]) == 200


def test_summary_counts_a_failed_evaluation_as_not_passed() -> None:
    items = [
        *normalize_model_items([_raw(), _raw()], section_count=3),
        not_evaluated("AI 평가", "시간 초과"),
    ]
    summary = summarize(items)
    assert (summary["total"], summary["passed"], summary["failed"]) == (3, 2, 1)
    assert summary["by_category"] == {
        "seo": {"total": 2, "passed": 2},
        "style": {"total": 1, "passed": 0},
    }
    assert "시간 초과" in items[-1]["message"]
    assert summarize([])["score"] == 0.0


@pytest.mark.parametrize(
    ("sections", "expected"),
    [
        ([2], [1]),
        ([3, 1, 3], [0, 2]),
        ([0, 9, "둘"], [0, 1, 2]),
        ([], [0, 1, 2]),
        (None, [0, 1, 2]),
    ],
)
def test_failed_item_points_at_sections(sections: object, expected: list[int]) -> None:
    """모델이 쓸 수 있는 번호를 주지 않으면 글 전체의 문제로 본다."""
    [item] = normalize_model_items([_raw(passed=False, sections=sections)], section_count=3)
    assert item["sections"] == expected


def test_pass_rate_ignores_what_was_not_evaluated() -> None:
    items = [_raw(), _raw(passed=False), not_evaluated("AI 평가", "시간 초과")]
    assert pass_rate(items) == 0.5
    assert pass_rate([]) == 0.0


def test_headings_settled_in_the_outline_are_not_sent_to_the_rewriter() -> None:
    items = [
        _raw(item=H2_KEYWORDS_ITEM, passed=False, message="제목", sections=[1]),
        _raw(item="격식체", passed=False, message="말투", sections=[0]),
    ]
    review = Review("본문", items, section_count=3, oracle_used=False)
    assert [finding.message for finding in review.findings] == ["격식체: 말투"]
    assert [row["sections"] for row in review.rows] == [[2], [1]]
