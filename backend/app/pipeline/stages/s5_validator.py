from __future__ import annotations

import json
from dataclasses import dataclass

from app.claude.client import ClaudeClient
from app.claude.prompts.oracle import OraclePrompt
from app.claude.prompts.validator import ValidatorPrompt
from app.config import settings
from app.pipeline.base import PipelineEvent, ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.brief import ArticleBrief
from app.pipeline.rewriter import ArticleRewriter, Finding
from app.pipeline.rule_checks import CheckTarget, run_rule_checks
from app.pipeline.validation_items import (
    normalize_model_items,
    not_evaluated,
    pass_rate,
    summarize,
)
from app.schemas.validation import RewriteSummary
from app.utils.drafts import Drafts
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger
from app.utils.markdown import section_heading, split_sections

logger = get_logger(__name__)

NO_GAIN = "고쳐 써도 점수가 오르지 않아 원문을 두었습니다"


@dataclass(frozen=True)
class Review:
    """본문 하나를 검증한 결과."""

    content: str
    items: list[dict]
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
            if item.get("sections")
        ]


class ValidatorStage(Stage):
    def __init__(
        self,
        claude: ClaudeClient,
        file_manager: FileManager,
        rewriter: ArticleRewriter | None = None,
        *,
        max_rewrites: int = 0,
    ) -> None:
        """rewriter 를 주면 기준에 못 미치는 본문을 max_rewrites 번까지 고쳐 쓴다."""
        self._claude = claude
        self._fm = file_manager
        self._rewriter = rewriter
        self._max_rewrites = max_rewrites if rewriter else 0
        self._prompt = ValidatorPrompt()
        self._oracle_prompt = OraclePrompt()

    @property
    def name(self) -> str:
        return "validator"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        content = self._fm.read_text(stage_input.slug, "final.md")
        if not content:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error="final.md를 찾을 수 없습니다",
            )

        brief = ArticleBrief.load(self._fm, stage_input)
        # 고쳐 쓰는 도중에 멈춰도 받은 답을 다시 묻지 않는다. 재검증은 늘 새로 묻는다.
        drafts = Drafts(self._fm, stage_input.slug) if self._max_rewrites else None
        review = await self._review(
            content, brief, drafts, use_oracle=bool(stage_input.data.get("use_oracle"))
        )
        record = None
        if drafts:
            review, record = await self._improve(review, brief, drafts, on_progress)
            latest = self._fm.read_text(stage_input.slug, "final.md") or content
            if latest != content:
                # 그 사이 사람이 고친 본문이 우선이다. 고쳐 쓴 것은 버리고 그 본문을 잰다.
                review = await self._review(latest, brief, drafts, use_oracle=review.oracle_used)
                record = None
            elif review.content != content:
                self._fm.backup_content(stage_input.slug)
                self._fm.write_text(stage_input.slug, "final.md", review.content)

        critique = {
            "validations": review.items,
            "summary": summarize(review.items),
            "oracle_used": review.oracle_used,
            "rewrite": record.model_dump() if record else None,
        }
        self._fm.write_json(stage_input.slug, "critique.json", critique)
        if drafts:
            drafts.clear()

        logger.info(
            "Validator 완료: %d/%d 통과 (%.0f%%), format=%s, oracle=%s, rewrite=%s",
            critique["summary"]["passed"],
            critique["summary"]["total"],
            critique["summary"]["score"] * 100,
            brief.format_spec.id,
            review.oracle_used,
            critique["rewrite"],
        )

        return StageOutput(
            stage_name=self.name,
            success=True,
            data=critique,
        )

    async def _improve(
        self,
        review: Review,
        brief: ArticleBrief,
        drafts: Drafts,
        on_progress: ProgressCallback | None,
    ) -> tuple[Review, RewriteSummary | None]:
        """걸린 섹션을 고쳐 쓰고 다시 검증한다. 점수가 오른 본문만 받아들인다."""
        assert self._rewriter is not None
        best = review
        record: RewriteSummary | None = None
        if not review.complete:
            # 모델이 답하지 못하는 때라 고쳐 써도 나아졌는지 잴 수 없다.
            return best, record
        for attempt in range(1, self._max_rewrites + 1):
            if best.score >= settings.rewrite_below_score or not best.findings:
                break
            record = record or RewriteSummary(
                attempts=0, score_before=best.score, score_after=best.score, sections=[]
            )
            record.attempts = attempt

            def report(done: int, total: int, heading: str, attempt: int = attempt) -> None:
                self._emit(on_progress, attempt, done, total, heading)

            report(0, len(frozenset().union(*(f.sections for f in best.findings))), "")
            rewrite = await self._rewriter.rewrite(
                best.content, best.findings, brief, drafts=drafts, on_section=report
            )
            if not rewrite.sections:
                record.kept_reason = _why_nothing_changed(rewrite.failures)
                break
            candidate = await self._review(
                rewrite.content, brief, drafts, use_oracle=best.oracle_used
            )
            if not candidate.complete or candidate.score <= best.score:
                record.kept_reason = NO_GAIN
                break
            best = candidate
            record.score_after = candidate.score
            record.sections = sorted({*record.sections, *(i + 1 for i in rewrite.sections)})
        return best, record

    async def _review(
        self, content: str, brief: ArticleBrief, drafts: Drafts | None, *, use_oracle: bool
    ) -> Review:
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

        use_oracle = use_oracle or len(content) >= settings.oracle_threshold_chars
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
        return Review(content, items, use_oracle)

    async def _evaluate(
        self,
        prompt: str,
        drafts: Drafts | None,
        *,
        section_count: int,
        label: str,
        prefix: str = "",
    ) -> list[dict]:
        """모델에 평가를 맡긴다. 실패해도 규칙 검사 결과는 살리고, 못 했다는 항목을 남긴다."""
        saved = drafts.find(prompt) if drafts else None
        if saved is not None:
            return json.loads(saved)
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

    def _emit(
        self,
        on_progress: ProgressCallback | None,
        attempt: int,
        done: int,
        total: int,
        heading: str,
    ) -> None:
        if not on_progress:
            return
        message = f"기준 미달 — 고쳐 쓰는 중 {attempt}/{self._max_rewrites}"
        if done:
            message += f" (섹션 {done}/{total}: {heading})"
        on_progress(
            PipelineEvent(
                event_type="stage_progress",
                stage=self.name,
                message=message,
                data={
                    "rewrite_attempt": attempt,
                    "max_rewrites": self._max_rewrites,
                    "total_sections": total,
                    "completed_sections": done,
                    "section_heading": heading,
                },
            )
        )


def _why_nothing_changed(failures: dict[int, str]) -> str:
    if not failures:
        return NO_GAIN
    by_reason: dict[str, list[str]] = {}
    for index, reason in failures.items():
        by_reason.setdefault(reason, []).append(str(index + 1))
    details = ", ".join(
        f"{reason} (섹션 {', '.join(numbers)})" for reason, numbers in by_reason.items()
    )
    return f"고쳐 쓴 답을 쓸 수 없어 원문을 두었습니다: {details}"
