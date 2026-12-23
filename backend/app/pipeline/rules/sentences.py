"""문장의 길이와 끝맺음이 사람이 쓴 글처럼 읽히는지 잰다."""

from __future__ import annotations

import re
import statistics

from app.config import settings
from app.pipeline.rules.result import geo, style
from app.pipeline.validation_items import CheckItem
from app.utils.markdown import without_code

# 같은 끝맺음이 이만큼 이어지면 단조롭다.
MAX_SAME_ENDINGS = 3
ENDING_LENGTH = 3
# 이보다 적으면 길이의 변화를 말할 수 없다.
MIN_SENTENCES = 5
# 평균 길이가 상한을 이만큼(자) 넘으면 0점
LONG_SENTENCE_RANGE = 40

_SENTENCE_END = re.compile(r"[.?!]\s")
_TAG = re.compile(r"<[^>]+>")
_MARK = re.compile(r"[#*\->`|]")


def check_slop_monotony(content: str) -> CheckItem:
    endings = [text[-ENDING_LENGTH:] for text in _sentences(content, longer_than=ENDING_LENGTH)]
    longest = streak = 1
    for previous, current in zip(endings, endings[1:], strict=False):
        streak = streak + 1 if current == previous else 1
        longest = max(longest, streak)
    passed = longest <= MAX_SAME_ENDINGS
    return style("문장 끝맺음 반복").result(
        passed,
        f"같은 끝맺음이 이어서 {longest}번"
        + ("" if passed else " — 어미를 바꿔 쓰는 것을 권장"),
        score=1.0 if passed else max(0.0, 1.0 - (longest - MAX_SAME_ENDINGS) * 0.25),
    )


def check_readability(content: str) -> CheckItem:
    name = style("가독성 점수")
    sentences = _sentences(_plain(content), longer_than=5)
    if not sentences:
        return name.result(False, "문장을 감지할 수 없습니다")
    average = statistics.fmean(len(text) for text in sentences)
    low, high = settings.sentence_length_min, settings.sentence_length_max
    message = f"평균 문장 길이 {average:.0f}자"
    if average < low:
        return name.result(False, f"{message} — 너무 짧음", score=average / low)
    if average > high:
        score = max(0.0, 1.0 - (average - high) / LONG_SENTENCE_RANGE)
        return name.result(False, f"{message} — 너무 김", score=score)
    return name.result(True, message)


def check_burstiness(content: str) -> CheckItem:
    name = geo("문장 길이의 변화")
    sentences = _sentences(_plain(content), longer_than=3)
    if len(sentences) < MIN_SENTENCES:
        return name.result(True, "문장 수 부족 (해당 없음)")
    spread = statistics.stdev(len(text) for text in sentences)
    wanted = settings.burstiness_min_std
    passed = spread >= wanted
    return name.result(
        passed,
        f"문장 길이 표준편차 {spread:.1f}"
        + ("" if passed else f" — {wanted} 이상 권장 (자연스러운 글)"),
        score=min(1.0, spread / wanted),
    )


def _sentences(text: str, *, longer_than: int) -> list[str]:
    found = (part.strip() for part in _SENTENCE_END.split(text))
    return [part for part in found if len(part) > longer_than]


def _plain(content: str) -> str:
    """코드 · 태그 · 마크다운 기호를 뺀 글."""
    return _MARK.sub("", _TAG.sub("", without_code(content)))
