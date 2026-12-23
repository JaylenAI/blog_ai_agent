"""본문 하나를 규칙과 모델로 검증한다."""

from __future__ import annotations

import json
from dataclasses import dataclass

from app.claude.client import ClaudeClient
from app.claude.prompts.oracle import OraclePrompt
from app.claude.prompts.validator import H2_KEYWORDS_ITEM, ValidatorPrompt
from app.config import settings
from app.pipeline.brief import ArticleBrief
from app.pipeline.rewriter import Finding
from app.pipeline.rules import CheckTarget, run_rule_checks
from app.pipeline.validation_items import (
    CheckItem,
    normalize_model_items,
    not_evaluated,
    pass_rate,
)
from app.utils.drafts import Drafts
from app.utils.logger import get_logger
from app.utils.markdown import reading_length, section_heading, split_sections

logger = get_logger(__name__)

# 대섹션 제목은 아웃라인 검수에서 사람이 정했다. 자동으로 고쳐 쓸 때 바꾸지 않는다.
SETTLED_BY_OUTLINE = frozenset({H2_KEYWORDS_ITEM})


@dataclass(frozen=True)
class Review:
    """본문 하나를 검증한 결과. items 의 sections 는 고칠 섹션의 순서(0부터)다."""

    content: str
    items: list[CheckItem]
    section_count: int
    oracle_used: bool

    @property
    def score(self) -> float:
        return round(pass_rate(self.items), 2)

    @property
    def complete(self) -> bool:
        return all(item.get("evaluated", True) for item in self.items)

    @property
    def findings(self) -> list[Finding]:
        """섹션을 고쳐 쓰면 풀 수 있는 지적."""
        return [
            Finding(f"{item['item']}: {item['message']}", frozenset(item["sections"]))
            for item in self.items
            if item.get("sections") and item["item"] not in SETTLED_BY_OUTLINE
        ]

    @property
    def rows(self) -> list[CheckItem]:
        """남겨서 보여 줄 항목. 섹션은 1부터 센 번호로 적고, 글 전체의 문제면 비운다."""

        def numbers(item: CheckItem) -> list[int]:
            found = item.get("sections", [])
            return [] if len(found) == self.section_count else [index + 1 for index in found]

        return [{**item, "sections": numbers(item)} for item in self.items]


class Reviewer:
    def __init__(self, claude: ClaudeClient) -> None:
        self._claude = claude
        self._prompt = ValidatorPrompt()
        self._oracle_prompt = OraclePrompt()

    async def review(
        self,
        content: str,
        brief: ArticleBrief,
        drafts: Drafts | None = None,
        *,
        use_oracle: bool = False,
    ) -> Review:
        """drafts 를 주면 같은 본문을 다시 물을 때 앞서 받은 답을 쓴다."""
        sections = split_sections(content)
        target = CheckTarget(
            content=content,
            sections=sections,
            title=brief.title,
            seo_keywords=brief.seo_keywords,
            spec=brief.format_spec,
            plan=brief.plan,
        )
        section_numbers = "\n".join(
            f"{number}. {section_heading(section).lstrip('# ')}"
            for number, section in enumerate(sections, start=1)
        )
        items = run_rule_checks(target)
        items += await self._evaluate(
            self._prompt.render(
                content=content,
                seo_keywords=brief.keywords_text,
                format_spec=brief.format_spec,
                section_numbers=section_numbers,
            ),
            drafts,
            section_count=len(sections),
            label="AI 평가",
        )

        use_oracle = use_oracle or reading_length(content) >= settings.oracle_threshold_chars
        if use_oracle:
            items += await self._evaluate(
                self._oracle_prompt.render(
                    content=content,
                    seo_keywords=brief.keywords_text,
                    section_numbers=section_numbers,
                ),
                drafts,
                section_count=len(sections),
                label="오라클 평가",
                prefix="[Oracle] ",
            )
        return Review(content, items, len(sections), use_oracle)

    async def _evaluate(
        self,
        prompt: str,
        drafts: Drafts | None,
        *,
        section_count: int,
        label: str,
        prefix: str = "",
    ) -> list[CheckItem]:
        """모델에 평가를 맡긴다. 실패해도 규칙 검사 결과는 살리고, 못 했다는 항목을 남긴다."""
        saved = drafts.find(prompt) if drafts else None
        if saved is not None:
            kept: list[CheckItem] = json.loads(saved)
            return kept
        try:
            result = await self._claude.run_json(prompt, list_key="validations")
        except (RuntimeError, ValueError) as e:
            logger.warning("%s 실패: %s", label, e)
            return [not_evaluated(label, e)]
        items = normalize_model_items(
            result.get("validations"), section_count=section_count, prefix=prefix
        )
        logger.info("%s 완료: %d 항목", label, len(items))
        if not items:
            return [not_evaluated(label, "쓸 수 있는 평가 항목이 없습니다")]
        if drafts:
            drafts.keep(prompt, json.dumps(items, ensure_ascii=False))
        return items
