"""검증 항목의 모양을 맞추고 요약한다.

항목은 규칙 검사와 모델 평가 두 곳에서 온다. 모델 응답은 필드가 빠지거나 형이 다를 수
있어 저장하거나 세기 전에 여기서 한 번 정리한다.
"""

from app.config import settings
from app.models.validation import ITEM_MAX_LENGTH, ValidationCategory

_CATEGORIES = {c.value for c in ValidationCategory}
_FALSE_WORDS = {"false", "no", "fail", "failed", "0"}


def normalize_model_items(raw: object, *, prefix: str = "") -> list[dict]:
    """모델이 준 평가 목록에서 쓸 수 있는 항목만 고른다.

    통과라고 해도 점수가 기준보다 낮으면 통과로 보지 않는다.
    """
    if not isinstance(raw, list):
        return []
    items = []
    for entry in raw:
        if not isinstance(entry, dict):
            continue
        category = str(entry.get("category", "")).strip().lower()
        name = str(entry.get("item", "")).strip()
        if category not in _CATEGORIES or not name:
            continue
        passed = _to_bool(entry.get("passed"))
        score = _to_score(entry.get("score"), default=1.0 if passed else 0.0)
        items.append(
            {
                "category": category,
                "item": f"{prefix}{name}"[:ITEM_MAX_LENGTH],
                "passed": passed and score >= settings.validation_pass_score,
                "score": score,
                "message": str(entry.get("message") or ""),
            }
        )
    return items


def not_evaluated(item: str, reason: object) -> dict:
    """평가를 하지 못했다는 사실을 항목으로 남긴다. 조용히 빼면 통과한 것처럼 보인다."""
    return {
        "category": ValidationCategory.STYLE.value,
        "item": item,
        "passed": False,
        "score": 0.0,
        "message": f"평가하지 못했습니다: {reason}",
    }


def summarize(items: list[dict]) -> dict:
    by_category: dict[str, dict[str, int]] = {}
    for item in items:
        counts = by_category.setdefault(item["category"], {"total": 0, "passed": 0})
        counts["total"] += 1
        counts["passed"] += bool(item["passed"])

    total = len(items)
    passed = sum(c["passed"] for c in by_category.values())
    return {
        "total": total,
        "passed": passed,
        "failed": total - passed,
        "score": round(passed / total, 2) if total else 0.0,
        "by_category": by_category,
    }


def _to_bool(value: object) -> bool:
    if isinstance(value, str):
        return value.strip().lower() not in _FALSE_WORDS
    return bool(value)


def _to_score(value: object, *, default: float) -> float:
    try:
        score = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    if score > 1.0:
        score /= 100
    return min(max(score, 0.0), 1.0)
