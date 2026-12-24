"""정해 둔 문구를 너무 자주 쓰는지 센다."""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass

from app.config import settings
from app.pipeline.rules.result import style
from app.pipeline.validation_items import CheckItem


@dataclass(frozen=True)
class PhraseCheck:
    item: str
    patterns: tuple[str, ...]
    limit: Callable[[], int]
    # 한도를 하나 넘을 때마다 깎는 점수
    penalty: float
    advice: str = ""

    def found(self, content: str) -> list[str]:
        return [hit for pattern in self.patterns for hit in re.findall(pattern, content)]

    def __call__(self, content: str) -> CheckItem:
        found = self.found(content)
        limit = self.limit()
        passed = len(found) <= limit
        message = f"{len(found)}회 감지"
        if not passed:
            phrases = ", ".join(dict.fromkeys(hit.strip() for hit in found))
            message += f" — {self.advice or f'{limit}회 이하 권장'} ({phrases})"
        score = 1.0 if passed else max(0.0, 1.0 - (len(found) - limit) * self.penalty)
        return style(self.item).result(passed, message, score=score)


check_slop_can_do = PhraseCheck(
    item="'~할 수 있습니다' 반복",
    patterns=(r"할 수 있습니다",),
    limit=lambda: settings.slop_can_do_threshold,
    penalty=0.15,
)
check_slop_empty_emphasis = PhraseCheck(
    item="빈 강조 표현",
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
    item="근거 없는 단정",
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
    item="AI가 자주 쓰는 표현",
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
