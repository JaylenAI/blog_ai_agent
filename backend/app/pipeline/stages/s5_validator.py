from __future__ import annotations

from typing import Any

from app.claude.client import ClaudeClient
from app.config import settings
from app.pipeline.base import PipelineEvent, ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.brief import ArticleBrief
from app.pipeline.figures import FigureUpdater
from app.pipeline.reviewer import Review, Reviewer
from app.pipeline.rewriter import ArticleRewriter, SectionDone
from app.pipeline.validation_items import summarize
from app.schemas.validation import RevisionSummary, RewriteSummary
from app.utils.drafts import Drafts
from app.utils.file_manager import CONTENT_FILE, CRITIQUE_FILE, FileManager
from app.utils.logger import get_logger
from app.utils.markdown import split_sections
from app.utils.text import fingerprint

logger = get_logger(__name__)

NO_GAIN = "고쳐 써도 점수가 오르지 않아 원문을 두었습니다"
NOTHING_TO_CHANGE = "요청에 맞춰 바꿀 곳을 찾지 못해 원문을 두었습니다"
EDITED_MEANWHILE = "고치는 동안 본문을 직접 저장해서 그 본문을 두었습니다"


class ValidatorStage(Stage):
    """본문을 검증한다. 사람이 고쳐 달라고 한 것이 있으면 그것부터 고친다."""

    def __init__(
        self,
        claude: ClaudeClient,
        file_manager: FileManager,
        rewriter: ArticleRewriter | None = None,
        *,
        max_rewrites: int = 0,
    ) -> None:
        """rewriter 를 주면 기준에 못 미치는 본문을 max_rewrites 번까지 고쳐 쓴다."""
        self._fm = file_manager
        self._reviewer = Reviewer(claude)
        self._figures = FigureUpdater(claude, file_manager)
        self._rewriter = rewriter
        self._max_rewrites = max_rewrites

    @property
    def name(self) -> str:
        return "validator"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        slug = stage_input.slug
        original = self._fm.read_text(slug, CONTENT_FILE)
        if not original:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error="검증할 본문이 없습니다",
            )

        brief = ArticleBrief.load(self._fm, stage_input)
        # 고쳐 쓰는 도중에 멈춰도 받은 답을 다시 묻지 않는다. 재검증은 늘 새로 묻는다.
        drafts = Drafts(self._fm, slug) if self._rewriter else None
        content = original
        revision: RevisionSummary | None = None
        rewrite: RewriteSummary | None = None
        if drafts and stage_input.feedback:
            content, revision = await self._revise(
                original, stage_input, brief, drafts, on_progress
            )
            if content == original and (saved := self._saved_critique(slug, original)):
                return self._finish(slug, {**saved, "revision": revision.model_dump()}, drafts)

        review = await self._reviewer.review(
            content, brief, drafts, use_oracle=bool(stage_input.data.get("use_oracle"))
        )
        if drafts and revision is None:
            review, rewrite = await self._improve(review, brief, drafts, on_progress)

        latest = self._fm.read_text(slug, CONTENT_FILE) or original
        if drafts and latest != original:
            # 그 사이 사람이 고친 본문이 우선이다. 고쳐 쓴 것은 버리고 그 본문을 잰다.
            review = await self._reviewer.review(
                latest, brief, drafts, use_oracle=review.oracle_used
            )
            rewrite = None
            if revision and revision.sections:
                revision = RevisionSummary(request=revision.request, kept_reason=EDITED_MEANWHILE)
        elif review.content != original:
            self._fm.replace_content(slug, review.content)

        critique = {
            "validations": review.rows,
            "summary": summarize(review.items),
            "oracle_used": review.oracle_used,
            "rewrite": rewrite.model_dump() if rewrite else None,
            "revision": revision.model_dump() if revision else None,
            # 나중에 본문을 고치면 이 결과가 옛것임을 알 수 있다.
            "content_hash": fingerprint(review.content),
        }
        return self._finish(slug, critique, drafts)

    def _finish(self, slug: str, critique: dict[str, Any], drafts: Drafts | None) -> StageOutput:
        self._fm.write_json(slug, CRITIQUE_FILE, critique)
        if drafts:
            drafts.clear()
        logger.info(
            "Validator 완료: %d/%d 통과, oracle=%s, rewrite=%s, revision=%s",
            critique["summary"]["passed"],
            critique["summary"]["total"],
            critique["oracle_used"],
            critique["rewrite"],
            critique["revision"],
        )
        return StageOutput(stage_name=self.name, success=True, data=critique)

    def _saved_critique(self, slug: str, content: str) -> dict[str, Any]:
        """바로 이 본문을 검증해 둔 결과. 없으면 비어 있다."""
        saved = self._fm.read_object(slug, CRITIQUE_FILE)
        return saved if saved.get("content_hash") == fingerprint(content) else {}

    async def _revise(
        self,
        content: str,
        stage_input: StageInput,
        brief: ArticleBrief,
        drafts: Drafts,
        on_progress: ProgressCallback | None,
    ) -> tuple[str, RevisionSummary]:
        """사람이 적은 요청대로 글과 그림을 고친다. 점수와 상관없이 받아들인다."""
        assert self._rewriter is not None
        request = stage_input.feedback
        chosen = {number - 1 for number in stage_input.feedback_sections}
        report = self._reporter(on_progress, "요청대로 고치는 중", {"requested": True})
        result = await self._rewriter.revise(
            content, request, chosen, brief, drafts=drafts, on_section=report
        )
        # 고치지 못한 섹션의 그림을 바꾸면 글과 어긋난다.
        asked = (chosen or set(range(len(split_sections(content))))) - result.failures.keys()
        if waiting := self._figures.count(stage_input.slug, result.content, asked):
            self._reporter(
                on_progress,
                "그림을 고친 글에 맞추는 중",
                {"requested": True, "status": "drawing"},
            )(0, waiting, "")
        figures = await self._figures.update(
            stage_input.slug, result.content, asked, request, drafts=drafts
        )
        changed = sorted({*result.sections, *figures.sections})
        kept = [_describe(result.failures), _describe_figures(figures.failed)]
        reason = " · ".join(filter(None, kept))
        return figures.content, RevisionSummary(
            request=request,
            sections=[index + 1 for index in changed],
            figures=figures.count,
            kept_reason=reason or ("" if changed else NOTHING_TO_CHANGE),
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
            rewrite = await self._rewriter.rewrite(
                best.content,
                best.findings,
                brief,
                drafts=drafts,
                on_section=self._reporter(
                    on_progress,
                    f"기준 미달 — 고쳐 쓰는 중 {attempt}/{self._max_rewrites}",
                    {"rewrite_attempt": attempt, "max_rewrites": self._max_rewrites},
                ),
            )
            if not rewrite.sections:
                record.kept_reason = _describe(rewrite.failures) or NO_GAIN
                break
            candidate = await self._reviewer.review(
                rewrite.content, brief, drafts, use_oracle=best.oracle_used
            )
            if not candidate.complete or candidate.score <= best.score:
                record.kept_reason = NO_GAIN
                break
            best = candidate
            record.score_after = candidate.score
            record.sections = sorted({*record.sections, *(i + 1 for i in rewrite.sections)})
        return best, record

    def _reporter(
        self, on_progress: ProgressCallback | None, message: str, data: dict[str, Any]
    ) -> SectionDone:
        def report(done: int, total: int, heading: str) -> None:
            if not on_progress:
                return
            on_progress(
                PipelineEvent(
                    event_type="stage_progress",
                    stage=self.name,
                    message=message + (f" (섹션 {done}/{total}: {heading})" if done else ""),
                    data={
                        **data,
                        "total_sections": total,
                        "completed_sections": done,
                        "section_heading": heading,
                    },
                )
            )

        return report


def _describe(failures: dict[int, str]) -> str:
    """고쳐 쓰지 못한 섹션과 이유. 모두 고쳤으면 빈 글자."""
    if not failures:
        return ""
    by_reason: dict[str, list[str]] = {}
    for index, reason in failures.items():
        by_reason.setdefault(reason, []).append(str(index + 1))
    details = ", ".join(
        f"{reason} (섹션 {', '.join(numbers)})" for reason, numbers in by_reason.items()
    )
    return f"고쳐 쓴 답을 쓸 수 없어 원문을 두었습니다: {details}"


def _describe_figures(failed: list[int]) -> str:
    if not failed:
        return ""
    numbers = ", ".join(str(index + 1) for index in failed)
    return f"그림을 다시 그리지 못해 앞 그림을 두었습니다 (섹션 {numbers})"
