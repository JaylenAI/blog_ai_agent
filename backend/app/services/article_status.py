"""글의 상태를 정하는 한 곳. 만드는 동안은 실행을 따르고, 그 밖에는 사람이 정한다."""

from datetime import UTC, datetime

from app.models.article import Article, ArticleStatus
from app.models.pipeline_run import PipelineRun, PipelineStage, PipelineStatus, RunKind

_AT_STAGE = {
    PipelineStage.ROUTER: ArticleStatus.RESEARCHING,
    PipelineStage.RESEARCHER: ArticleStatus.RESEARCHING,
    PipelineStage.OUTLINER: ArticleStatus.OUTLINING,
    PipelineStage.GATE_ONE: ArticleStatus.GATE_ONE,
    PipelineStage.GENERATOR: ArticleStatus.GENERATING,
    PipelineStage.VALIDATOR: ArticleStatus.VALIDATING,
    PipelineStage.GATE_TWO: ArticleStatus.REVIEW,
    PipelineStage.PUBLISHER: ArticleStatus.REVIEW,
}


def follow_run(article: Article, run: PipelineRun) -> None:
    """실행이 간 데까지 맞춘다. 검증만 다시 하는 실행은 글의 상태를 바꾸지 않는다."""
    if run.kind == RunKind.ARTICLE:
        article.status = _status_of(article, run)


def _status_of(article: Article, run: PipelineRun) -> ArticleStatus:
    match run.status:
        case PipelineStatus.COMPLETED:
            return ArticleStatus.READY
        case PipelineStatus.FAILED:
            return ArticleStatus.FAILED
        case PipelineStatus.CANCELLED | PipelineStatus.INTERRUPTED:
            return ArticleStatus.PUBLISHED if article.published_at else ArticleStatus.DRAFT
        case _:
            return _AT_STAGE[run.current_stage]


def set_by_hand(article: Article, status: ArticleStatus) -> None:
    article.status = status
    if status == ArticleStatus.PUBLISHED:
        article.published_at = article.published_at or datetime.now(UTC)
    elif not article.published_url:
        article.published_at = None


def record_publication(article: Article, url: str) -> None:
    """블로그에 올린 주소를 적는다. 주소만 고치면 처음 올린 날은 그대로 둔다."""
    article.published_url = url
    set_by_hand(article, ArticleStatus.PUBLISHED)


def clear_publication(article: Article) -> None:
    article.published_url = ""
    set_by_hand(article, ArticleStatus.READY)
