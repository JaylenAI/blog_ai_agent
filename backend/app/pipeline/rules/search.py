"""검색 엔진과 답변 엔진이 글을 찾고 인용하기 좋은지 잰다."""

from __future__ import annotations

import re

from app.config import settings
from app.pipeline.rules.result import NO_KEYWORDS, aeo, geo, seo
from app.pipeline.validation_items import CheckItem

TITLE_MAX_LENGTH = 60
# 정해 둔 키워드 가운데 본문에 나와야 하는 비율
KEYWORDS_PRESENT = 0.5
# 소제목 가운데 키워드가 들어가야 하는 비율
HEADINGS_WITH_KEYWORD = 0.3
MIN_DEFINITIONS = 2
MIN_NUMBERS = 3
# 비교하는 말이 이만큼 나오면 표가 있어야 한다.
COMPARISONS_NEED_TABLE = 2

COMPARISON = re.compile(r"(?:비교|차이점|장단점|vs\.?|versus|대비)", re.IGNORECASE)
_HEADING = re.compile(r"^#{2,3}\s+(.+)$", re.MULTILINE)
_IMAGE_ALT = re.compile(r"!\[([^\]]*)\]\(")
_NUMBER = re.compile(r"\d+(?:\.\d+)?(?:%|퍼센트|배|억|만|천|GB|MB|ms|초|분|시간)")
_DEFINITIONS = (
    re.compile(r"(?:이란|란|은|는)\s*[^.]*(?:을 의미|를 의미|을 뜻|를 뜻|이다|입니다)"),
    re.compile(r"(?:정의|개념|의미)(?:는|란|에 대해)"),
    re.compile(r"즉,?\s+"),
)


def check_title_length(title: str) -> CheckItem:
    length = len(title)
    passed = 0 < length <= TITLE_MAX_LENGTH
    return seo(f"제목 길이 ({TITLE_MAX_LENGTH}자 이내)").result(
        passed, f"{length}자" + ("" if passed else f" — {TITLE_MAX_LENGTH}자 초과")
    )


def check_keyword_presence(content: str, keywords: list[str]) -> CheckItem:
    name = seo("키워드 본문 출현")
    if not keywords:
        return name.result(False, NO_KEYWORDS)
    text = content.lower()
    missing = [keyword for keyword in keywords if keyword.lower() not in text]
    found = len(keywords) - len(missing)
    ratio = found / len(keywords)
    passed = ratio >= KEYWORDS_PRESENT
    return name.result(
        passed,
        f"{found}/{len(keywords)} 키워드 출현"
        + ("" if passed else f" — 빠진 키워드: {', '.join(missing)}"),
        score=ratio,
    )


def keyword_density(text: str, keyword: str) -> float:
    """본문 글자 가운데 키워드가 차지하는 비율."""
    return text.lower().count(keyword.lower()) * len(keyword) / len(text) if text else 0.0


def check_keyword_density(content: str, keywords: list[str]) -> CheckItem:
    low, high = settings.keyword_density_min, settings.keyword_density_max
    wanted = f"{low * 100:.1f}~{high * 100:.1f}%"
    name = seo(f"키워드 밀도 ({wanted})")
    if not keywords:
        return name.result(False, NO_KEYWORDS)
    if not content:
        return name.result(False, "본문 없음")
    primary = keywords[0].lower()
    density = keyword_density(content, primary)
    passed = low <= density <= high
    # 가운데 값에서 2%p 벗어나면 0점
    score = 1.0 if passed else max(0.0, 1.0 - abs(density - (low + high) / 2) * 50)
    return name.result(
        passed,
        f"'{primary}' 밀도 {density * 100:.2f}%" + ("" if passed else f" — {wanted} 권장"),
        score=score,
    )


def check_heading_keyword(content: str, keywords: list[str]) -> CheckItem:
    name = seo("소제목에 키워드 포함")
    if not keywords:
        return name.result(False, NO_KEYWORDS)
    headings = [heading.lower() for heading in _HEADING.findall(content)]
    if not headings:
        return name.result(False, "소제목 없음")
    lowered = [keyword.lower() for keyword in keywords]
    matched = sum(any(keyword in heading for keyword in lowered) for heading in headings)
    ratio = matched / len(headings)
    passed = ratio >= HEADINGS_WITH_KEYWORD
    return name.result(
        passed,
        f"{matched}/{len(headings)} 소제목에 키워드 포함"
        + ("" if passed else f" — {HEADINGS_WITH_KEYWORD:.0%} 이상 권장"),
        score=min(1.0, ratio / HEADINGS_WITH_KEYWORD),
    )


def check_image_alt(content: str) -> CheckItem:
    name = seo("이미지 설명(alt)")
    images = _IMAGE_ALT.findall(content)
    if not images:
        return name.result(True, "이미지 없음 (해당 없음)")
    empty = sum(not alt.strip() for alt in images)
    if empty:
        return name.result(
            False,
            f"{len(images)}개 이미지 중 {empty}개에 설명이 없음",
            score=1.0 - empty / len(images),
        )
    return name.result(True, f"{len(images)}개 이미지에 모두 설명이 있음")


def check_definition_patterns(content: str) -> CheckItem:
    hits = sum(len(pattern.findall(content)) for pattern in _DEFINITIONS)
    passed = hits >= MIN_DEFINITIONS
    return aeo("뜻을 풀어 주는 문장").result(
        passed,
        f"{hits}개 문장 발견"
        + ("" if passed else f" — {MIN_DEFINITIONS}개 이상 권장 (AI 답변 추출에 유리)"),
        score=min(1.0, hits / MIN_DEFINITIONS),
    )


def check_comparison_tables(content: str) -> CheckItem:
    name = aeo("비교 표")
    hints = len(COMPARISON.findall(content))
    if hints >= COMPARISONS_NEED_TABLE and "<table" not in content.lower():
        return name.result(False, f"비교 키워드 {hints}회 감지 — 비교표 추가 권장", score=0.3)
    return name.result(True, "통과" + (f" (비교 키워드 {hints}회)" if hints else ""))


def check_quantitative_data(content: str) -> CheckItem:
    count = len(_NUMBER.findall(content))
    passed = count >= MIN_NUMBERS
    return geo("숫자로 된 근거").result(
        passed,
        f"{count}개 발견" + ("" if passed else f" — {MIN_NUMBERS}개 이상 권장 (AI 인용에 유리)"),
        score=min(1.0, count / MIN_NUMBERS),
    )
