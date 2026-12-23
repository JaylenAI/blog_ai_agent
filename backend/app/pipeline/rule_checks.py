"""규칙으로 재는 검사. 모델을 부르지 않는다.

검사마다 걸렸을 때 고쳐 써야 할 섹션을 함께 정한다. 글 전체가 아니라 그 섹션만 고친다.
"""

from __future__ import annotations

import re
import statistics
from collections.abc import Callable
from dataclasses import dataclass

from app.config import settings
from app.formats.schema import FormatSpec, LengthPlan
from app.utils.markdown import split_sections

# 표와 코드가 많은 글은 글자 수가 늘어난다. 조금 넘친 것까지 다시 쓰게 하지는 않는다.
CHARS_TOLERANCE = 2000
SECTIONS_TOLERANCE = 3
# 정의 문장은 글 앞쪽에 있어야 답변 엔진이 가져간다.
DEFINITION_SECTIONS = 2

_COMPARISON = re.compile(r"(?:비교|차이점|장단점|vs\.?|versus|대비)", re.IGNORECASE)


@dataclass(frozen=True)
class CheckTarget:
    """검사할 글과 기준."""

    content: str
    sections: list[str]
    title: str
    seo_keywords: list[str]
    spec: FormatSpec
    plan: LengthPlan


@dataclass(frozen=True)
class PhraseCheck:
    """정해 둔 문구가 한도보다 많이 나오는지 센다."""

    item: str
    patterns: tuple[str, ...]
    limit: Callable[[], int]
    penalty: float
    advice: str = ""

    def found(self, content: str) -> list[str]:
        return [hit for pattern in self.patterns for hit in re.findall(pattern, content)]

    def __call__(self, content: str) -> dict:
        found = self.found(content)
        limit = self.limit()
        passed = len(found) <= limit
        message = f"{len(found)}회 감지"
        if not passed:
            phrases = ", ".join(dict.fromkeys(hit.strip() for hit in found))
            message += f" — {self.advice or f'{limit}회 이하 권장'} ({phrases})"
        score = 1.0 if passed else max(0.0, 1.0 - (len(found) - limit) * self.penalty)
        return {
            "category": "style",
            "item": self.item,
            "passed": passed,
            "score": round(score, 2),
            "message": message,
        }


check_slop_can_do = PhraseCheck(
    item="AI 슬롭: '~할 수 있습니다' 반복",
    patterns=(r"할 수 있습니다",),
    limit=lambda: settings.slop_can_do_threshold,
    penalty=0.15,
)
check_slop_empty_emphasis = PhraseCheck(
    item="AI 슬롭: 빈 강조 표현",
    patterns=(
        r"매우 중요",
        r"핵심적입니다",
        r"가장 중요한",
        r"굉장히 중요",
        r"매우 핵심",
        r"반드시 알아야",
    ),
    limit=lambda: settings.slop_emphasis_threshold,
    penalty=0.2,
)
check_slop_superlatives = PhraseCheck(
    item="AI 슬롭: 근거 없는 단정",
    patterns=(
        r"최고의\s",
        r"유일한\s",
        r"가장 좋은\s",
        r"가장 뛰어난\s",
        r"완벽한\s",
        r"없어서는 안 될\s",
    ),
    limit=lambda: settings.slop_superlatives_threshold,
    penalty=0.25,
    advice="근거 제시 필요",
)
check_ai_tell_words = PhraseCheck(
    item="AI Tell-word 감지",
    patterns=(
        r"살펴보겠습니다",
        r"알아보겠습니다",
        r"알아보도록 하겠습니다",
        r"확인해 보겠습니다",
        r"다루어 보겠습니다",
        r"이해하는 것이 중요합니다",
        r"주목할 만합니다",
        r"주목할 필요가 있습니다",
        r"과언이 아닙니다",
    ),
    limit=lambda: settings.tell_word_threshold,
    penalty=0.15,
)


def check_char_count(content: str, plan: LengthPlan) -> dict:
    count = len(content)
    min_chars = plan.chars[0]
    max_chars = plan.chars[1] + CHARS_TOLERANCE
    passed = min_chars <= count <= max_chars
    return {
        "category": "style",
        "item": f"분량 검증 ({min_chars:,}~{max_chars:,}자)",
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "message": f"공백 포함 {count:,}자" + ("" if passed else _outside(count, min_chars)),
    }


def _outside(count: int, minimum: int) -> str:
    return " — 모자랍니다" if count < minimum else " — 넘었습니다"


def check_section_count(content: str, plan: LengthPlan) -> dict:
    count = len(split_sections(content))
    low, high = plan.sections.min, plan.sections.max + SECTIONS_TOLERANCE
    passed = low <= count <= high
    return {
        "category": "style",
        "item": f"섹션 수 검증 ({low}~{high}개)",
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "message": f"{count}개 섹션" + ("" if passed else _outside(count, low)),
    }


def check_intro_section(content: str, spec: FormatSpec) -> dict:
    keywords = spec.validation.intro_keywords
    found = any(kw in content for kw in keywords)
    return {
        "category": "style",
        "item": f"도입 섹션 존재 ({', '.join(keywords)})",
        "passed": found,
        "score": 1.0 if found else 0.0,
        "message": "확인됨" if found else "도입 섹션 없음",
    }


def check_conclusion_section(content: str, spec: FormatSpec) -> dict:
    keywords = spec.validation.closing_keywords
    found = any(kw in content for kw in keywords)
    return {
        "category": "style",
        "item": f"마무리 섹션 존재 ({', '.join(keywords)})",
        "passed": found,
        "score": 1.0 if found else 0.0,
        "message": "확인됨" if found else "마무리 섹션 없음",
    }


def check_no_faq(content: str) -> dict:
    upper = content.upper()
    has_faq = "FAQ" in upper or "자주 묻는" in content
    return {
        "category": "style",
        "item": "FAQ 섹션 미포함",
        "passed": not has_faq,
        "score": 1.0 if not has_faq else 0.0,
        "message": "통과" if not has_faq else "FAQ 섹션 감지됨",
    }


def check_no_references_section(content: str) -> dict:
    markers = ["## 참고 자료", "## 참고자료", "## References"]
    has_refs = any(m in content for m in markers)
    return {
        "category": "style",
        "item": "참고 자료 목록 섹션 미포함",
        "passed": not has_refs,
        "score": 1.0 if not has_refs else 0.0,
        "message": "통과" if not has_refs else "참고 자료 목록 섹션 감지됨",
    }


def check_html_tables(content: str) -> dict:
    no_code = re.sub(r"```[\s\S]*?```", "", content)
    has_pipe_table = "|---" in no_code or "| ---" in no_code
    if has_pipe_table:
        return {
            "category": "style",
            "item": "HTML 표 사용",
            "passed": False,
            "score": 0.0,
            "message": "마크다운 파이프 표 감지됨 — HTML <table> 사용 필요",
        }
    return {
        "category": "style",
        "item": "HTML 표 사용",
        "passed": True,
        "score": 1.0,
        "message": "통과",
    }


def check_title_length(title: str) -> dict:
    length = len(title)
    passed = 0 < length <= 60
    return {
        "category": "seo",
        "item": "제목 길이 (60자 이내)",
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "message": f"{length}자" + ("" if passed else " — 60자 초과"),
    }


def check_keyword_presence(content: str, keywords: list[str]) -> dict:
    if not keywords:
        return {
            "category": "seo",
            "item": "키워드 본문 출현",
            "passed": False,
            "score": 0.0,
            "message": "키워드 정보 없음",
        }

    missing = [kw for kw in keywords if kw.lower() not in content.lower()]
    found = len(keywords) - len(missing)
    ratio = found / len(keywords)
    passed = ratio >= 0.5
    return {
        "category": "seo",
        "item": "키워드 본문 출현",
        "passed": passed,
        "score": round(ratio, 2),
        "message": f"{found}/{len(keywords)} 키워드 출현"
        + ("" if passed else f" — 빠진 키워드: {', '.join(missing)}"),
    }


def check_slop_monotony(content: str) -> dict:
    sentences = re.split(r"[.?!]\s", content)
    endings = [s.strip()[-3:] for s in sentences if len(s.strip()) > 3]
    max_streak = 1
    streak = 1
    for i in range(1, len(endings)):
        if endings[i] == endings[i - 1]:
            streak += 1
            max_streak = max(max_streak, streak)
        else:
            streak = 1
    passed = max_streak < 4
    return {
        "category": "style",
        "item": "AI 슬롭: 문장 구조 반복",
        "passed": passed,
        "score": 1.0 if passed else max(0.0, 1.0 - (max_streak - 3) * 0.25),
        "message": (
            f"최대 연속 동일 어미 {max_streak}회"
            + ("" if passed else " — 다양한 어미 사용 권장")
        ),
    }


def check_readability(content: str) -> dict:
    plain = re.sub(r"```[\s\S]*?```", "", content)
    plain = re.sub(r"<[^>]+>", "", plain)
    plain = re.sub(r"[#*\->`|]", "", plain)
    sentences = [s.strip() for s in re.split(r"[.?!]\s", plain) if len(s.strip()) > 5]
    if not sentences:
        return {
            "category": "style",
            "item": "가독성 점수",
            "passed": False,
            "score": 0.0,
            "message": "문장을 감지할 수 없습니다",
        }
    avg_len = sum(len(s) for s in sentences) / len(sentences)
    passed = settings.sentence_length_min <= avg_len <= settings.sentence_length_max
    if avg_len < settings.sentence_length_min:
        score = avg_len / settings.sentence_length_min
        msg = f"평균 문장 길이 {avg_len:.0f}자 — 너무 짧음"
    elif avg_len > settings.sentence_length_max:
        score = max(0.0, 1.0 - (avg_len - settings.sentence_length_max) / 40)
        msg = f"평균 문장 길이 {avg_len:.0f}자 — 너무 김"
    else:
        score = 1.0
        msg = f"평균 문장 길이 {avg_len:.0f}자"
    return {
        "category": "style",
        "item": "가독성 점수",
        "passed": passed,
        "score": round(score, 2),
        "message": msg,
    }


def keyword_density(text: str, keyword: str) -> float:
    """본문 글자 가운데 키워드가 차지하는 비율."""
    return text.lower().count(keyword.lower()) * len(keyword) / len(text) if text else 0.0


def check_keyword_density(content: str, keywords: list[str]) -> dict:
    if not keywords:
        return {
            "category": "seo",
            "item": "키워드 밀도 (0.5~2.5%)",
            "passed": False,
            "score": 0.0,
            "message": "키워드 정보 없음",
        }
    primary = keywords[0].lower()
    if not content:
        return {
            "category": "seo",
            "item": "키워드 밀도 (0.5~2.5%)",
            "passed": False,
            "score": 0.0,
            "message": "본문 없음",
        }
    density = keyword_density(content, primary)
    passed = settings.keyword_density_min <= density <= settings.keyword_density_max
    return {
        "category": "seo",
        "item": "키워드 밀도 (0.5~2.5%)",
        "passed": passed,
        "score": 1.0 if passed else max(0.0, 1.0 - abs(density - 0.015) * 50),
        "message": f"'{primary}' 밀도 {density * 100:.2f}%"
        + ("" if passed else " — 0.5~2.5% 권장"),
    }


def check_heading_keyword(content: str, keywords: list[str]) -> dict:
    if not keywords:
        return {
            "category": "seo",
            "item": "H2/H3 키워드 포함",
            "passed": False,
            "score": 0.0,
            "message": "키워드 정보 없음",
        }
    headings = re.findall(r"^#{2,3}\s+(.+)$", content, re.MULTILINE)
    if not headings:
        return {
            "category": "seo",
            "item": "H2/H3 키워드 포함",
            "passed": False,
            "score": 0.0,
            "message": "H2/H3 헤딩 없음",
        }
    kw_lower = [kw.lower() for kw in keywords]
    matched = sum(
        1 for h in headings if any(kw in h.lower() for kw in kw_lower)
    )
    ratio = matched / len(headings)
    passed = ratio >= 0.3
    return {
        "category": "seo",
        "item": "H2/H3 키워드 포함",
        "passed": passed,
        "score": round(min(1.0, ratio / 0.3), 2),
        "message": f"{matched}/{len(headings)} 헤딩에 키워드 포함"
        + ("" if passed else " — 30% 이상 권장"),
    }


def check_image_alt(content: str) -> dict:
    images = re.findall(r"!\[([^\]]*)\]\(", content)
    if not images:
        return {
            "category": "seo",
            "item": "이미지 alt 텍스트",
            "passed": True,
            "score": 1.0,
            "message": "이미지 없음 (해당 없음)",
        }
    empty_alt = sum(1 for alt in images if not alt.strip())
    passed = empty_alt == 0
    return {
        "category": "seo",
        "item": "이미지 alt 텍스트",
        "passed": passed,
        "score": 1.0 if passed else round(1.0 - empty_alt / len(images), 2),
        "message": f"{len(images)}개 이미지 중 {empty_alt}개 alt 누락"
        if not passed
        else f"{len(images)}개 이미지 모두 alt 있음",
    }


def check_definition_patterns(content: str) -> dict:
    patterns = [
        r"(?:이란|란|은|는)\s*[^.]*(?:을 의미|를 의미|을 뜻|를 뜻|이다|입니다)",
        r"(?:정의|개념|의미)(?:는|란|에 대해)",
        r"즉,?\s+",
    ]
    hits = sum(len(re.findall(p, content)) for p in patterns)
    passed = hits >= 2
    return {
        "category": "aeo",
        "item": "정의 패턴 (AEO)",
        "passed": passed,
        "score": min(1.0, hits / 2),
        "message": f"{hits}개 정의 패턴 감지"
        + ("" if passed else " — 2개 이상 권장 (AI 답변 추출에 유리)"),
    }


def check_comparison_tables(content: str) -> dict:
    has_table = "<table" in content.lower()
    comparison_hints = len(_COMPARISON.findall(content))
    if comparison_hints >= 2 and not has_table:
        return {
            "category": "aeo",
            "item": "비교 테이블 (AEO)",
            "passed": False,
            "score": 0.3,
            "message": f"비교 키워드 {comparison_hints}회 감지 — 비교표 추가 권장",
        }
    return {
        "category": "aeo",
        "item": "비교 테이블 (AEO)",
        "passed": True,
        "score": 1.0,
        "message": "통과" + (f" (비교 키워드 {comparison_hints}회)" if comparison_hints else ""),
    }


def check_quantitative_data(content: str) -> dict:
    number_patterns = re.findall(
        r"\d+(?:\.\d+)?(?:%|퍼센트|배|억|만|천|GB|MB|ms|초|분|시간)", content
    )
    passed = len(number_patterns) >= 3
    return {
        "category": "geo",
        "item": "정량적 데이터 (GEO)",
        "passed": passed,
        "score": min(1.0, len(number_patterns) / 3),
        "message": f"{len(number_patterns)}개 수치 데이터 감지"
        + ("" if passed else " — 3개 이상 권장 (AI 인용에 유리)"),
    }


def check_burstiness(content: str) -> dict:
    plain = re.sub(r"```[\s\S]*?```", "", content)
    plain = re.sub(r"<[^>]+>", "", plain)
    plain = re.sub(r"[#*\->`|]", "", plain)
    sentences = [s.strip() for s in re.split(r"[.?!]\s", plain) if len(s.strip()) > 3]
    if len(sentences) < 5:
        return {
            "category": "geo",
            "item": "Burstiness 점수",
            "passed": True,
            "score": 1.0,
            "message": "문장 수 부족 (해당 없음)",
        }
    lengths = [len(s) for s in sentences]
    std = statistics.stdev(lengths)
    passed = std >= settings.burstiness_min_std
    return {
        "category": "geo",
        "item": "Burstiness 점수",
        "passed": passed,
        "score": min(1.0, std / settings.burstiness_min_std) if not passed else 1.0,
        "message": f"문장 길이 표준편차 {std:.1f}"
        + ("" if passed else f" — {settings.burstiness_min_std} 이상 권장 (자연스러운 글)"),
    }


Locator = Callable[[CheckTarget], list[int]]


def _everywhere(target: CheckTarget) -> list[int]:
    return list(range(len(target.sections)))


def _first(count: int) -> Locator:
    return lambda target: _everywhere(target)[:count]


def _middle(target: CheckTarget) -> list[int]:
    return _everywhere(target)[1:-1]


def _where(matches: Callable[[str], object]) -> Locator:
    return lambda target: [i for i, text in enumerate(target.sections) if matches(text)]


def _failing(check: Callable[[str], dict]) -> Locator:
    """섹션 하나만 놓고 재도 걸리는 곳."""
    return _where(lambda text: not check(text)["passed"])


def _off_density(target: CheckTarget) -> list[int]:
    """모자라면 키워드가 드문 섹션을, 넘치면 몰려 있는 섹션을 고친다."""
    if not target.seo_keywords:
        return []
    keyword = target.seo_keywords[0]
    low, high = settings.keyword_density_min, settings.keyword_density_max
    too_low = keyword_density(target.content, keyword) < low
    return _where(
        lambda text: keyword_density(text, keyword) < low
        if too_low
        else keyword_density(text, keyword) > high
    )(target)


@dataclass(frozen=True)
class Rule:
    check: Callable[[CheckTarget], dict]
    # 비어 있으면 섹션을 고쳐 써서 풀 수 없다. 제목과 섹션 구성은 검수에서 정한 그대로 둔다.
    locate: Locator | None = None


def _of_content(check: Callable[[str], dict], locate: Locator) -> Rule:
    return Rule(lambda target: check(target.content), locate)


def _of_phrases(check: PhraseCheck) -> Rule:
    return _of_content(check, _where(check.found))


RULES = (
    Rule(lambda t: check_char_count(t.content, t.plan), _everywhere),
    Rule(lambda t: check_section_count(t.content, t.plan)),
    Rule(lambda t: check_intro_section(t.content, t.spec)),
    Rule(lambda t: check_conclusion_section(t.content, t.spec)),
    _of_content(check_no_faq, _failing(check_no_faq)),
    Rule(lambda t: check_no_references_section(t.content)),
    _of_content(check_html_tables, _failing(check_html_tables)),
    Rule(lambda t: check_title_length(t.title)),
    Rule(lambda t: check_keyword_presence(t.content, t.seo_keywords), _first(1)),
    _of_phrases(check_slop_can_do),
    _of_phrases(check_slop_empty_emphasis),
    _of_content(check_slop_monotony, _failing(check_slop_monotony)),
    _of_phrases(check_slop_superlatives),
    _of_content(check_readability, _failing(check_readability)),
    Rule(lambda t: check_keyword_density(t.content, t.seo_keywords), _off_density),
    Rule(lambda t: check_heading_keyword(t.content, t.seo_keywords)),
    _of_content(check_image_alt, _failing(check_image_alt)),
    _of_content(check_definition_patterns, _first(DEFINITION_SECTIONS)),
    _of_content(check_comparison_tables, _where(_COMPARISON.search)),
    _of_content(check_quantitative_data, _middle),
    _of_phrases(check_ai_tell_words),
    _of_content(check_burstiness, _failing(check_burstiness)),
)


def rule_items(spec: FormatSpec, plan: LengthPlan) -> list[tuple[str, str]]:
    """재는 항목의 분류와 이름. 이름은 검사 결과에만 있어 빈 글을 재어 얻는다."""
    blank = CheckTarget(content="", sections=[], title="", seo_keywords=[], spec=spec, plan=plan)
    return [(result["category"], result["item"]) for result in run_rule_checks(blank)]


def run_rule_checks(target: CheckTarget) -> list[dict]:
    """걸린 항목에는 고쳐 쓸 섹션의 순서(0부터)를 sections 로 붙인다."""
    results = []
    for rule in RULES:
        result = rule.check(target)
        if not result["passed"] and rule.locate:
            result["sections"] = rule.locate(target)
        results.append(result)
    return results
