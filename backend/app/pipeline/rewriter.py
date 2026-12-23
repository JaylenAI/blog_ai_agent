"""검증에 걸린 섹션만 골라 고쳐 쓴다. 나머지 섹션은 한 글자도 바꾸지 않는다."""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field

from app.claude.client import ClaudeClient
from app.claude.prompts.rewriter import RewriterPrompt
from app.pipeline.brief import ArticleBrief
from app.pipeline.rule_checks import CHARS_TOLERANCE
from app.schemas.settings import BrandPersona
from app.utils.drafts import Drafts
from app.utils.logger import get_logger
from app.utils.markdown import (
    code_blocks,
    image_paths,
    replace_code_blocks,
    section_heading,
    split_lead,
    split_sections,
    strip_wrapping_code_fence,
)

logger = get_logger(__name__)

# 분량이 어긋난 글은 허용 범위의 끝이 아니라 조금 안쪽을 겨냥한다.
LENGTH_MARGIN = 0.05
# 고친 섹션이 겨냥한 분량의 이만큼도 안 되면 내용을 잃은 것으로 본다.
MIN_KEPT_SHARE = 0.6


@dataclass(frozen=True)
class Finding:
    """고쳐야 할 점 하나. sections 는 고쳐 쓸 섹션의 순서(0부터)다."""

    message: str
    sections: frozenset[int]


@dataclass(frozen=True)
class Rewrite:
    content: str
    sections: list[int] = field(default_factory=list)
    # 고쳐 쓰지 못한 섹션과 그 이유
    failures: dict[int, str] = field(default_factory=dict)


# (끝난 수, 전체 수, 방금 끝난 섹션의 제목)
SectionDone = Callable[[int, int, str], None]


class ArticleRewriter:
    def __init__(self, claude: ClaudeClient, persona: BrandPersona | None = None) -> None:
        self._claude = claude
        self._persona = persona
        self._prompt = RewriterPrompt()

    async def rewrite(
        self,
        content: str,
        findings: Iterable[Finding],
        brief: ArticleBrief,
        *,
        drafts: Drafts,
        on_section: SectionDone,
    ) -> Rewrite:
        sections = split_sections(content)
        by_section: dict[int, list[str]] = {}
        for finding in findings:
            for index in finding.sections:
                if index < len(sections):
                    by_section.setdefault(index, []).append(finding.message)
        if not by_section:
            return Rewrite(content)

        headings = "\n".join(section_heading(section) for section in sections)
        scale = _length_scale(len(content), brief.plan.chars)
        done = 0

        async def improve(index: int, messages: list[str]) -> str | ValueError | RuntimeError:
            nonlocal done
            # 첫 섹션 앞에 붙은 글 제목은 고치지 않는다.
            lead, section = split_lead(sections[index])
            target = round(len(section) * scale)
            prompt = self._prompt.render(
                topic=brief.topic,
                title=brief.title,
                references=brief.references,
                seo_keywords=brief.keywords_text,
                format_spec=brief.format_spec,
                persona=self._persona,
                headings=headings,
                findings="\n".join(f"- {message}" for message in messages),
                section=section,
                current_chars=f"{len(section):,}",
                target_chars=f"{target:,}",
            )
            try:
                return lead + await self._ask(prompt, section, target, drafts)
            except (ValueError, RuntimeError) as e:
                logger.warning("섹션 %d 고쳐 쓰기 실패 (원문 유지): %s", index + 1, e)
                return e
            finally:
                done += 1
                on_section(done, len(by_section), section_heading(section).lstrip("# "))

        order = sorted(by_section)
        answers = await asyncio.gather(*(improve(index, by_section[index]) for index in order))
        rewritten, failures = [], {}
        for index, answer in zip(order, answers, strict=True):
            if isinstance(answer, Exception):
                failures[index] = str(answer)
            elif answer != sections[index]:
                sections[index] = answer
                rewritten.append(index)
        return Rewrite("\n\n".join(sections) if rewritten else content, rewritten, failures)

    async def _ask(self, prompt: str, section: str, target: int, drafts: Drafts) -> str:
        if (saved := drafts.find(prompt)) is not None:
            return saved
        response = await self._claude.run(prompt)
        answer = strip_wrapping_code_fence(response.text.strip()).strip()
        kept = keep_structure(section, answer, min_chars=round(target * MIN_KEPT_SHARE))
        drafts.keep(prompt, kept)
        return kept


def keep_structure(before: str, after: str, *, min_chars: int) -> str:
    """고친 글에 제목 · 코드 · 이미지 · 표가 그대로 있는지 본다. 잃었으면 ValueError.

    코드는 원문을 다시 끼워 넣어 한 글자도 달라지지 않게 한다.
    """
    sections = split_sections(after)
    if len(sections) != 1 or section_heading(after) != section_heading(before):
        raise ValueError("소제목이 바뀌었습니다")
    originals = code_blocks(before)
    if len(code_blocks(after)) != len(originals):
        raise ValueError("코드 블록의 수가 달라졌습니다")
    if sorted(image_paths(after)) != sorted(image_paths(before)):
        raise ValueError("이미지가 빠지거나 바뀌었습니다")
    if after.count("<table") < before.count("<table"):
        raise ValueError("표가 빠졌습니다")
    if len(after) < min_chars:
        raise ValueError(f"내용이 너무 줄었습니다 ({len(after):,}자)")
    return replace_code_blocks(after, originals)


def _length_scale(chars: int, allowed: tuple[int, int]) -> float:
    low, high = allowed
    if chars < low:
        return low * (1 + LENGTH_MARGIN) / chars
    if chars > high + CHARS_TOLERANCE:
        return high * (1 - LENGTH_MARGIN) / chars
    return 1.0
