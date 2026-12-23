"""분량과 구성이 형식과 스타일 가이드를 지키는지 잰다."""

from __future__ import annotations

from app.formats.schema import FormatSpec, LengthPlan
from app.pipeline.rules.result import style
from app.pipeline.validation_items import CheckItem
from app.utils.markdown import reading_length, split_sections, without_code

# 조금 넘친 것까지 다시 쓰게 하지는 않는다.
CHARS_TOLERANCE = 2000
SECTIONS_TOLERANCE = 3

REFERENCE_HEADINGS = ("## 참고 자료", "## 참고자료", "## References")
PIPE_TABLE_RULES = ("|---", "| ---")


def check_char_count(content: str, plan: LengthPlan) -> CheckItem:
    count = reading_length(content)
    low, high = plan.chars[0], plan.chars[1] + CHARS_TOLERANCE
    passed = low <= count <= high
    return style(f"분량 검증 ({low:,}~{high:,}자)").result(
        passed,
        f"공백 포함 {count:,}자(코드와 태그 제외)" + ("" if passed else _outside(count, low)),
    )


def check_section_count(content: str, plan: LengthPlan) -> CheckItem:
    count = len(split_sections(content))
    low, high = plan.sections.min, plan.sections.max + SECTIONS_TOLERANCE
    passed = low <= count <= high
    return style(f"섹션 수 검증 ({low}~{high}개)").result(
        passed, f"{count}개 섹션" + ("" if passed else _outside(count, low))
    )


def _outside(count: int, minimum: int) -> str:
    return " — 모자랍니다" if count < minimum else " — 넘었습니다"


def check_intro_section(content: str, spec: FormatSpec) -> CheckItem:
    return _has_section(content, "도입 섹션", spec.validation.intro_keywords)


def check_conclusion_section(content: str, spec: FormatSpec) -> CheckItem:
    return _has_section(content, "마무리 섹션", spec.validation.closing_keywords)


def _has_section(content: str, what: str, keywords: list[str]) -> CheckItem:
    found = any(keyword in content for keyword in keywords)
    return style(f"{what} 존재 ({', '.join(keywords)})").result(
        found, "확인됨" if found else f"{what} 없음"
    )


def check_no_faq(content: str) -> CheckItem:
    absent = "FAQ" not in content.upper() and "자주 묻는" not in content
    return style("FAQ 섹션 미포함").result(absent, "통과" if absent else "FAQ 섹션 감지됨")


def check_no_references_section(content: str) -> CheckItem:
    absent = not any(heading in content for heading in REFERENCE_HEADINGS)
    return style("참고 자료 목록 섹션 미포함").result(
        absent, "통과" if absent else "참고 자료 목록 섹션 감지됨"
    )


def check_html_tables(content: str) -> CheckItem:
    text = without_code(content)
    passed = not any(rule in text for rule in PIPE_TABLE_RULES)
    return style("HTML 표 사용").result(
        passed, "통과" if passed else "마크다운 파이프 표 감지됨 — HTML <table> 사용 필요"
    )
