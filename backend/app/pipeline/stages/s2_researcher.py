import asyncio

from app.claude.client import ClaudeClient
from app.config import settings
from app.pipeline.base import PipelineEvent, ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.subagents.base import LibrarianSubagent, Reference
from app.pipeline.subagents.librarian_blog_en import BlogEnLibrarian
from app.pipeline.subagents.librarian_blog_kr import BlogKrLibrarian
from app.pipeline.subagents.librarian_github import GithubLibrarian
from app.pipeline.subagents.librarian_official import OfficialLibrarian
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger
from app.utils.tasks import gather_within

logger = get_logger(__name__)

SOURCE_LABELS = {
    "official": "공식 문서",
    "github": "GitHub",
    "blog_en": "영문 블로그",
    "blog_kr": "국내 블로그",
}
# 늦은 갈래를 접고 모은 자료를 저장할 시간을 남긴다.
SEARCH_TIME_SHARE = 0.9


class ResearcherStage(Stage):
    def __init__(self, claude: ClaudeClient, file_manager: FileManager) -> None:
        self._fm = file_manager
        self._librarians = [
            OfficialLibrarian(claude),
            GithubLibrarian(claude),
            BlogEnLibrarian(claude),
            BlogKrLibrarian(claude),
        ]

    @property
    def name(self) -> str:
        return "researcher"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        queries = stage_input.data.get("search_queries") or self._saved_queries(stage_input.slug)
        if not queries:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error="검색어가 없습니다. 처음부터 다시 시도해 주세요",
            )

        limit = stage_input.time_limit
        results = await gather_within(
            [
                self._search(librarian, stage_input.topic, queries, on_progress)
                for librarian in self._librarians
            ],
            limit * SEARCH_TIME_SHARE if limit else None,
        )

        found: list[Reference] = []
        failed: dict[str, str] = {}
        for librarian, result in zip(self._librarians, results, strict=True):
            if isinstance(result, BaseException):
                failed[librarian.source_type] = _reason(result)
                logger.warning("%s 실패: %s", librarian.name, _reason(result))
            else:
                found.extend(result)

        references = _deduplicate(found)
        references.sort(key=lambda r: r.relevance_score, reverse=True)
        refs_data = [
            {
                "url": r.url,
                "title": r.title,
                "summary": r.summary,
                "source_type": r.source_type,
                "relevance_score": r.relevance_score,
            }
            for r in references
        ]
        self._fm.write_json(stage_input.slug, "references.json", refs_data)

        if len(references) < settings.min_references:
            return StageOutput(
                stage_name=self.name, success=False, error=_shortage(len(references), failed)
            )

        by_source = {
            source: sum(r.source_type == source for r in references) for source in SOURCE_LABELS
        }
        logger.info("Researcher 완료: 총 %d건 %s", len(references), by_source)
        return StageOutput(
            stage_name=self.name,
            success=True,
            data={
                "references": refs_data,
                "total_count": len(references),
                "by_source": by_source,
                "failed_sources": failed,
            },
        )

    async def _search(
        self,
        librarian: LibrarianSubagent,
        topic: str,
        queries: list[str],
        on_progress: ProgressCallback | None,
    ) -> list[Reference]:
        references = await librarian.search(topic, queries)
        if on_progress:
            source = librarian.source_type
            on_progress(
                PipelineEvent(
                    event_type="stage_progress",
                    stage=self.name,
                    message=f"{SOURCE_LABELS.get(source, source)} {len(references)}건",
                    data={"source": source, "count": len(references)},
                )
            )
        return references

    def _saved_queries(self, slug: str) -> list[str]:
        """이 스테이지부터 이어서 할 때는 앞 스테이지의 결과가 파일에만 있다."""
        meta = self._fm.read_json(slug, "meta.json")
        return meta.get("search_queries", []) if isinstance(meta, dict) else []


def _reason(error: BaseException) -> str:
    if isinstance(error, asyncio.CancelledError):
        return "정한 시간 안에 끝나지 않았습니다"
    return str(error) or type(error).__name__


def _shortage(count: int, failed: dict[str, str]) -> str:
    message = f"참고자료가 {count}건으로 최소 기준({settings.min_references}건)에 모자랍니다"
    by_reason: dict[str, list[str]] = {}
    for source, why in failed.items():
        by_reason.setdefault(why, []).append(str(SOURCE_LABELS.get(source, source)))
    reasons = [f"{', '.join(sources)}: {why}" for why, sources in by_reason.items()]
    return " / ".join([message, *reasons])


def _deduplicate(refs: list[Reference]) -> list[Reference]:
    return list({ref.url: ref for ref in reversed(refs)}.values())[::-1]
