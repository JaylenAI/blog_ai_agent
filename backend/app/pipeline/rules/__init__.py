"""규칙으로 재는 검사. 모델을 부르지 않는다.

검사마다 걸렸을 때 고쳐 써야 할 섹션을 함께 정한다. 글 전체가 아니라 그 섹션만 고친다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from app.config import settings
from app.formats.schema import FormatSpec, LengthPlan
from app.pipeline.rules import phrases, search, sentences, structure
from app.pipeline.rules.result import CheckTarget
from app.pipeline.validation_items import CheckItem

__all__ = ["RULES", "CheckTarget", "rule_items", "run_rule_checks"]

# 정의 문장은 글 앞쪽에 있어야 답변 엔진이 가져간다.
DEFINITION_SECTIONS = 2

ContentCheck = Callable[[str], CheckItem]
Locator = Callable[[CheckTarget], list[int]]


def _everywhere(target: CheckTarget) -> list[int]:
    return list(range(len(target.sections)))


def _first(count: int) -> Locator:
    return lambda target: _everywhere(target)[:count]


def _middle(target: CheckTarget) -> list[int]:
    return _everywhere(target)[1:-1]


def _where(matches: Callable[[str], object]) -> Locator:
    return lambda target: [i for i, text in enumerate(target.sections) if matches(text)]


def _failing(check: ContentCheck) -> Locator:
    """섹션 하나만 놓고 재도 걸리는 곳."""
    return _where(lambda text: not check(text)["passed"])


def _off_density(target: CheckTarget) -> list[int]:
    """모자라면 키워드가 드문 섹션을, 넘치면 몰려 있는 섹션을 고친다."""
    if not target.seo_keywords:
        return []
    keyword = target.seo_keywords[0]
    low, high = settings.keyword_density_min, settings.keyword_density_max
    too_low = search.keyword_density(target.content, keyword) < low
    return _where(
        lambda text: search.keyword_density(text, keyword) < low
        if too_low
        else search.keyword_density(text, keyword) > high
    )(target)


@dataclass(frozen=True)
class Rule:
    check: Callable[[CheckTarget], CheckItem]
    # 비어 있으면 섹션을 고쳐 써서 풀 수 없다. 제목과 섹션 구성은 검수에서 정한 그대로 둔다.
    locate: Locator | None = None


def _of_content(check: ContentCheck, locate: Locator | None = None) -> Rule:
    return Rule(lambda target: check(target.content), locate or _failing(check))


def _of_phrases(check: phrases.PhraseCheck) -> Rule:
    return _of_content(check, _where(check.found))


RULES = (
    Rule(lambda t: structure.check_char_count(t.content, t.plan), _everywhere),
    Rule(lambda t: structure.check_section_count(t.content, t.plan)),
    Rule(lambda t: structure.check_intro_section(t.content, t.spec)),
    Rule(lambda t: structure.check_conclusion_section(t.content, t.spec)),
    _of_content(structure.check_no_faq),
    Rule(lambda t: structure.check_no_references_section(t.content)),
    _of_content(structure.check_html_tables),
    Rule(lambda t: search.check_title_length(t.title)),
    Rule(lambda t: search.check_keyword_presence(t.content, t.seo_keywords), _first(1)),
    _of_phrases(phrases.check_slop_can_do),
    _of_phrases(phrases.check_slop_empty_emphasis),
    _of_content(sentences.check_slop_monotony),
    _of_phrases(phrases.check_slop_superlatives),
    _of_content(sentences.check_readability),
    Rule(lambda t: search.check_keyword_density(t.content, t.seo_keywords), _off_density),
    Rule(lambda t: search.check_heading_keyword(t.content, t.seo_keywords)),
    _of_content(search.check_image_alt),
    _of_content(search.check_definition_patterns, _first(DEFINITION_SECTIONS)),
    _of_content(search.check_comparison_tables, _where(search.COMPARISON.search)),
    _of_content(search.check_quantitative_data, _middle),
    _of_phrases(phrases.check_ai_tell_words),
    _of_content(sentences.check_burstiness),
)


def rule_items(spec: FormatSpec, plan: LengthPlan) -> list[tuple[str, str]]:
    """재는 항목의 분류와 이름. 이름은 검사 결과에만 있어 빈 글을 재어 얻는다."""
    blank = CheckTarget(content="", sections=[], title="", seo_keywords=[], spec=spec, plan=plan)
    return [(result["category"], result["item"]) for result in run_rule_checks(blank)]


def run_rule_checks(target: CheckTarget) -> list[CheckItem]:
    """걸린 항목에는 고쳐 쓸 섹션의 순서(0부터)를 sections 로 붙인다."""
    results = []
    for rule in RULES:
        result = rule.check(target)
        if not result["passed"] and rule.locate:
            result["sections"] = rule.locate(target)
        results.append(result)
    return results
