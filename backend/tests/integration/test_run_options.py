"""시작할 때 고른 옵션과 저장한 설정이 실제 실행에 반영되는지 확인한다."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.article_repo import ArticleRepository
from app.db.repositories.pipeline_repo import PipelineRepository
from app.models.article import Article, ArticleLength
from app.models.pipeline_run import PipelineRun, PipelineStatus
from app.pipeline.base import PipelineEvent
from app.schemas.settings import BrandPersona, GeneralSettings
from app.services.pipeline_service import PipelineService
from app.services.user_settings import UserSettings
from app.utils.file_manager import FileManager

from .conftest import (
    MOCK_LIBRARIAN_RESPONSES,
    MOCK_OUTLINE_RESPONSE,
    MOCK_ROUTER_RESPONSE,
    build_mock_claude,
)

GENERAL = GeneralSettings(
    stage_timeout=600, image_generation_enabled=False, max_images_per_article=4, log_level="INFO"
)
LONG_CHARS = "12,000~15,000자"


async def _article(session: AsyncSession) -> Article:
    return await ArticleRepository(session).create(
        Article(slug="options", title="주제", topic="주제")
    )


async def _run_of(session: AsyncSession, article: Article) -> PipelineRun:
    return (await PipelineRepository(session).find_by_article_id(article.id))[0]


def _save_general(**changes: object) -> None:
    UserSettings().save(GENERAL.model_copy(update=changes))


async def test_long_article_keeps_its_length_after_gate_one(
    db_session: AsyncSession, tmp_file_manager: FileManager
) -> None:
    _save_general()
    article = await _article(db_session)
    claude = build_mock_claude(full_pipeline=True)
    service = PipelineService(db_session, claude, tmp_file_manager)
    async for _ in service.start_pipeline(
        article.id, format_id="tutorial", length=ArticleLength.LONG
    ):
        pass
    outline_prompt = claude.run_json.call_args_list[-1].args[0]
    assert LONG_CHARS in outline_prompt
    assert "9~12개" in outline_prompt

    # 검수는 다른 요청에서 이어진다. 옵션은 DB 에서 읽어야 한다.
    await db_session.refresh(article)
    assert (article.length, article.format_id) == ("long", "tutorial")
    run = await _run_of(db_session, article)
    claude.run_json.side_effect = None
    claude.run_json.return_value = {"validations": []}
    async for _ in PipelineService(db_session, claude, tmp_file_manager).resume_pipeline(run.id):
        pass
    assert LONG_CHARS in claude.run.call_args_list[0].args[0]

    critique = tmp_file_manager.read_json("options", "critique.json")
    assert critique["validations"][0]["item"] == "분량 검증 (12,000~17,000자)"


async def test_retry_uses_the_options_of_the_failed_run(
    db_session: AsyncSession, tmp_file_manager: FileManager
) -> None:
    _save_general()
    article = await _article(db_session)
    claude = build_mock_claude(full_pipeline=True)
    claude.run.side_effect = RuntimeError("CLI 오류")
    service = PipelineService(db_session, claude, tmp_file_manager)
    async for _ in service.start_pipeline(
        article.id, auto_gate_one=True, format_id="concept", length=ArticleLength.LONG
    ):
        pass
    failed = await _run_of(db_session, article)
    assert failed.status == PipelineStatus.FAILED
    assert (failed.auto_gate_one, failed.format_selected) == (True, True)

    claude.run_json.side_effect = [
        {**MOCK_ROUTER_RESPONSE, "recommended_format": "tutorial"},
        *MOCK_LIBRARIAN_RESPONSES,
        MOCK_OUTLINE_RESPONSE,
    ]
    events: list[PipelineEvent] = [e async for e in service.retry_pipeline(failed.id)]
    assert "gate_pending" not in {e.event_type for e in events}  # 검수 1 자동이 유지된다
    assert "stage_error" in {e.event_type for e in events}
    assert article.format_id == "concept"


async def test_router_choice_is_saved_on_the_article(
    db_session: AsyncSession, tmp_file_manager: FileManager
) -> None:
    article = await _article(db_session)
    claude = build_mock_claude()
    claude.run_json.side_effect = [
        {**MOCK_ROUTER_RESPONSE, "recommended_format": "tutorial"},
        *MOCK_LIBRARIAN_RESPONSES,
        MOCK_OUTLINE_RESPONSE,
    ]
    async for _ in PipelineService(db_session, claude, tmp_file_manager).start_pipeline(
        article.id
    ):
        pass
    await db_session.refresh(article)
    assert (article.format_id, article.length) == ("tutorial", "standard")


async def test_image_and_persona_settings_apply_to_the_next_run(
    db_session: AsyncSession, tmp_file_manager: FileManager
) -> None:
    _save_general(image_generation_enabled=True, max_images_per_article=1)
    UserSettings().save(BrandPersona(name="테크 전문가"))
    article = await _article(db_session)
    claude = build_mock_claude(full_pipeline=True)
    async for _ in PipelineService(db_session, claude, tmp_file_manager).start_pipeline(
        article.id, auto_gate_one=True
    ):
        pass
    json_calls_with_images = claude.run_json.await_count
    assert "테크 전문가" in claude.run.call_args_list[0].args[0]

    _save_general()
    second = await ArticleRepository(db_session).create(
        Article(slug="second", title="주제", topic="주제")
    )
    claude = build_mock_claude(full_pipeline=True)
    async for _ in PipelineService(db_session, claude, tmp_file_manager).start_pipeline(
        second.id, auto_gate_one=True
    ):
        pass
    # 그림을 끄면 그림 계획을 묻는 호출이 빠진다.
    assert claude.run_json.await_count == json_calls_with_images - 1
