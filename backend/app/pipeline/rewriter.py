"""완성된 본문에서 필요한 섹션만 골라 고쳐 쓴다. 나머지 섹션은 한 글자도 바꾸지 않는다."""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Collection, Iterable
from dataclasses import dataclass, field

from app.claude.client import ClaudeClient
from app.claude.prompts.rewriter import RevisionPrompt, RewriterPrompt, SectionEditPrompt
from app.pipeline.brief import ArticleBrief
from app.pipeline.rules.structure import CHARS_TOLERANCE
from app.schemas.settings import BrandPersona
from app.utils.drafts import Drafts
from app.utils.logger import get_logger
from app.utils.markdown import (
    code_blocks,
    image_paths,
    reading_length,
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
# (원문, 고친 글, 겨냥한 글자 수) → 받아들일 글. 쓸 수 없으면 ValueError.
Accept = Callable[[str, str, int], str]


@dataclass(frozen=True)
class _Edit:
    """섹션을 고치는 방법."""

    prompt: SectionEditPrompt
    accept: Accept
    # 지금 분량에 곱해 겨냥할 분량을 정한다.
    scale: float = 1.0


class ArticleRewriter:
    def __init__(self, claude: ClaudeClient, persona: BrandPersona | None = None) -> None:
        self._claude = claude
        self._persona = persona

    async def rewrite(
        self,
        content: str,
        findings: Iterable[Finding],
        brief: ArticleBrief,
        *,
        drafts: Drafts,
        on_section: SectionDone,
    ) -> Rewrite:
        """검증에 걸린 섹션을 고쳐 쓴다."""
        edit = _Edit(
            RewriterPrompt(), _accept_fix, _length_scale(reading_length(content), brief.plan.chars)
        )
        return await self._apply(content, findings, edit, brief, drafts, on_section)

    async def revise(
        self,
        content: str,
        request: str,
        sections: Collection[int],
        brief: ArticleBrief,
        *,
        drafts: Drafts,
        on_section: SectionDone,
    ) -> Rewrite:
        """사람이 적은 요청을 반영한다. 섹션을 고르지 않았으면 모든 섹션에 묻는다."""
        chosen = frozenset(sections or range(len(split_sections(content))))
        edit = _Edit(RevisionPrompt(), accept_revision)
        return await self._apply(
            content, [Finding(request, chosen)], edit, brief, drafts, on_section
        )

    async def _apply(
        self,
        content: str,
        findings: Iterable[Finding],
        edit: _Edit,
        brief: ArticleBrief,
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
        done = 0

        async def improve(index: int, messages: list[str]) -> str | ValueError | RuntimeError:
            nonlocal done
            # 첫 섹션 앞에 붙은 글 제목은 고치지 않는다.
            lead, section = split_lead(sections[index])
            current = reading_length(section)
            target = round(current * edit.scale)
            prompt = edit.prompt.render(
                topic=brief.topic,
                title=brief.title,
                references=brief.references,
                seo_keywords=brief.keywords_text,
                format_spec=brief.format_spec,
                persona=self._persona,
                headings=headings,
                notes="\n".join(f"- {message}" for message in messages),
                section=section,
                current_chars=f"{current:,}",
                target_chars=f"{target:,}",
            )
            try:
                return lead + await self._ask(prompt, section, target, edit.accept, drafts)
            except (ValueError, RuntimeError) as e:
                logger.warning("섹션 %d 고쳐 쓰기 실패 (원문 유지): %s", index + 1, e)
                return e
            finally:
                done += 1
                on_section(done, len(by_section), section_heading(section).lstrip("# "))

        on_section(0, len(by_section), "")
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

    async def _ask(
        self, prompt: str, section: str, target: int, accept: Accept, drafts: Drafts
    ) -> str:
        if (saved := drafts.find(prompt)) is not None:
            return saved
        response = await self._claude.run(prompt)
        # 「고친 섹션입니다」 처럼 소제목 앞에 붙인 말은 글이 아니다.
        _, answer = split_lead(strip_wrapping_code_fence(response.text.strip()).strip())
        kept = accept(section, answer, target)
        drafts.keep(prompt, kept)
        return kept


def _accept_fix(before: str, after: str, target: int) -> str:
    return keep_structure(before, after, min_chars=round(target * MIN_KEPT_SHARE))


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
    if (length := reading_length(after)) < min_chars:
        raise ValueError(f"내용이 너무 줄었습니다 ({length:,}자)")
    return replace_code_blocks(after, originals)


def accept_revision(before: str, after: str, _target: int = 0) -> str:
    """사람이 요청한 수정은 넓게 받아들인다. 글이 깨지는 것만 막는다."""
    if len(split_sections(after)) != 1:
        raise ValueError("섹션 하나로 돌아오지 않았습니다")
    if not after.partition("\n")[2].strip():
        raise ValueError("본문 없이 소제목만 돌아왔습니다")
    if after.count("```") % 2:
        raise ValueError("답이 코드 블록 중간에서 끊겼습니다")
    if set(image_paths(after)) - set(image_paths(before)):
        raise ValueError("없는 이미지를 넣었습니다")
    return after


def _length_scale(chars: int, allowed: tuple[int, int]) -> float:
    low, high = allowed
    if chars < low:
        return low * (1 + LENGTH_MARGIN) / chars
    if chars > high + CHARS_TOLERANCE:
        return high * (1 - LENGTH_MARGIN) / chars
    return 1.0
