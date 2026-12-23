from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from app.claude.client import ClaudeClient
from app.claude.prompts.generator import GeneratorPrompt
from app.utils.drafts import Drafts
from app.utils.logger import get_logger
from app.utils.markdown import code_blocks, reading_length, strip_wrapping_code_fence

if TYPE_CHECKING:
    from app.formats.schema import FormatSpec, LengthPlan
    from app.schemas.settings import BrandPersona

logger = get_logger(__name__)

MAX_SECTION_RETRIES = 2
MIN_SECTION_CHARS = 100
# 바로 앞의 이만큼은 글 전체를, 그보다 앞은 코드만 보여 준다.
RECENT_SECTIONS = 3


def _planned_chars(section: dict[str, Any]) -> int | None:
    """아웃라인이 정한 이 섹션의 분량. 모델이 준 값이라 숫자가 아닐 수 있다."""
    planned = section.get("estimated_words")
    return planned if isinstance(planned, int) and planned > 0 else None


@dataclass(frozen=True)
class SectionResult:
    section_number: int
    heading: str
    content: str
    success: bool
    error: str = ""
    char_count: int = 0
    retry_count: int = 0
    # 멈추기 전에 써 둔 것을 그대로 썼다.
    reused: bool = False


class SectionWriter:
    def __init__(self, claude: ClaudeClient, prompt: GeneratorPrompt) -> None:
        self._claude = claude
        self._prompt = prompt

    async def write_section(
        self,
        *,
        topic: str,
        title: str,
        section: dict[str, Any],
        section_number: int,
        total_sections: int,
        previous_sections: list[str],
        references: str,
        seo_keywords: str,
        format_spec: FormatSpec,
        plan: LengthPlan,
        full_outline: str,
        drafts: Drafts,
        persona: BrandPersona | None = None,
    ) -> SectionResult:
        heading = section.get("heading", f"섹션 {section_number}")
        key_points = "\n".join(
            f"  - {p}" for p in section.get("key_points", [])
        )

        prev_text = "\n\n---\n\n".join(previous_sections[-RECENT_SECTIONS:])
        earlier_code = "\n\n".join(
            block for text in previous_sections[:-RECENT_SECTIONS] for block in code_blocks(text)
        )

        prompt_text = self._prompt.render_section(
            topic=topic,
            title=title,
            section_heading=heading,
            section_key_points=key_points or "없음",
            section_number=section_number,
            total_sections=total_sections,
            previous_sections_text=prev_text,
            earlier_code=earlier_code,
            references=references,
            seo_keywords=seo_keywords,
            format_spec=format_spec,
            plan=plan,
            planned_chars=_planned_chars(section),
            persona=persona,
            full_outline=full_outline,
        )

        if (saved := drafts.find(prompt_text)) is not None:
            return SectionResult(
                section_number=section_number,
                heading=heading,
                content=saved,
                success=True,
                char_count=reading_length(saved),
                reused=True,
            )

        last_error = ""
        for attempt in range(MAX_SECTION_RETRIES + 1):
            try:
                response = await self._claude.run(prompt_text)
            except RuntimeError as e:
                logger.error(
                    "섹션 %d '%s' Claude CLI 실패: %s",
                    section_number, heading, e,
                )
                return SectionResult(
                    section_number=section_number,
                    heading=heading,
                    content="",
                    success=False,
                    error=str(e),
                    retry_count=attempt,
                )

            # LLM이 섹션 본문을 ```markdown ... ```으로 감싸는 경우 제거
            content = strip_wrapping_code_fence(response.text.strip()).strip()

            if len(content) < MIN_SECTION_CHARS:
                last_error = (
                    f"섹션 내용이 너무 짧습니다 ({len(content)}자)"
                )
                logger.warning(
                    "섹션 %d '%s' 너무 짧음 (시도 %d/%d): %d자",
                    section_number,
                    heading,
                    attempt + 1,
                    MAX_SECTION_RETRIES + 1,
                    len(content),
                )
                continue

            drafts.keep(prompt_text, content)
            logger.info(
                "섹션 %d/%d '%s' 작성 완료: %d자",
                section_number,
                total_sections,
                heading,
                len(content),
            )
            return SectionResult(
                section_number=section_number,
                heading=heading,
                content=content,
                success=True,
                char_count=reading_length(content),
                retry_count=attempt,
            )

        return SectionResult(
            section_number=section_number,
            heading=heading,
            content="",
            success=False,
            error=f"{last_error}. {MAX_SECTION_RETRIES + 1}번 시도했습니다",
            retry_count=MAX_SECTION_RETRIES + 1,
        )
