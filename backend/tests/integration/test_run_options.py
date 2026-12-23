"""시작할 때 고른 옵션과 저장한 설정이 실제 실행에 반영되는지 확인한다."""

from app.schemas.settings import BrandPersona, GeneralSettings
from app.services.user_settings import UserSettings

from .conftest import FakeCli, RunningApp

GENERAL = GeneralSettings(
    stage_timeout=600,
    image_generation_enabled=False,
    max_images_per_article=4,
    max_rewrites=0,
    log_level="INFO",
)
LONG_CHARS = {"concept": "10,000~13,000자", "tutorial": "12,000~15,000자"}


def _save_general(**changes: object) -> None:
    UserSettings().save(GENERAL.model_copy(update=changes))


async def test_long_article_keeps_its_length_after_gate_one(
    app: RunningApp, cli: FakeCli
) -> None:
    article_id = await app.article()
    run_id = (await app.start(article_id, format_id="tutorial", length="long"))["data"]["run_id"]
    assert LONG_CHARS["tutorial"] in cli.prompts("outliner")[0]
    assert "9~12개" in cli.prompts("outliner")[0]

    # 검수는 다른 요청에서 이어진다. 옵션은 DB 에서 읽어야 한다.
    await app.approve(run_id)
    assert LONG_CHARS["tutorial"] in cli.prompts("section")[0]
    items = (await app.get(f"/articles/{article_id}/validations"))["validations"]
    assert "분량 검증 (12,000~17,000자)" in [item["item"] for item in items]


async def test_resumed_run_keeps_its_options(app: RunningApp, cli: FakeCli) -> None:
    article_id = await app.article()
    cli.behave(section={"mode": "is_error"}, router={"formats": "tutorial"})
    failed = await app.start(article_id, auto_gate_one=True, format_id="concept", length="long")
    cli.behave(router={"formats": "tutorial"})

    events = await app.resume(failed["data"]["run_id"])

    gates = [event["stage"] for event in events if event["event_type"] == "gate_pending"]
    assert gates == ["gate_two"]  # 검수 1 자동이 유지된다
    assert (await app.get(f"/articles/{article_id}"))["format_id"] == "concept"
    assert LONG_CHARS["concept"] in cli.prompts("section")[-1]


async def test_router_choice_is_saved_on_the_article(app: RunningApp, cli: FakeCli) -> None:
    cli.behave(router={"formats": "tutorial"})
    article_id = await app.article()
    await app.start(article_id)
    assert (await app.get(f"/articles/{article_id}"))["format_id"] == "tutorial"


async def test_image_and_persona_settings_apply_to_the_next_run(
    app: RunningApp, cli: FakeCli
) -> None:
    _save_general(image_generation_enabled=True, max_images_per_article=1)
    UserSettings().save(BrandPersona(name="테크 전문가"))
    await app.start(await app.article(), auto_gate_one=True)
    assert "테크 전문가" in cli.prompts("section")[0]
    assert (cli.calls("image_plan"), cli.calls("image_gen")) == (1, 1)

    _save_general()
    await app.start(await app.article("다른 주제"), auto_gate_one=True)
    assert (cli.calls("image_plan"), cli.calls("image_gen")) == (1, 1)
