from httpx import AsyncClient

from app.claude.prompts.generator import GeneratorPrompt
from app.formats import get_format_registry
from app.schemas.settings import BrandPersona
from app.services.user_settings import UserSettings

CUSTOM = {
    "name": "테크 전문가",
    "tone": "차분한 격식체",
    "writing_style": "교육자",
    "target_audience": "초보 개발자",
    "vocabulary_level": "초급",
    "emoji_usage": True,
    "first_person": "저",
}
SPEC = get_format_registry().get("concept")
SECTION = {
    "section_number": 1,
    "total_sections": 8,
    "section_heading": "1. 들어가며",
    "section_key_points": "- 요점",
    "full_outline": "",
    "references": "",
    "seo_keywords": "",
    "title": "제목",
    "topic": "주제",
    "previous_sections_text": "",
    "format_spec": SPEC,
    "plan": SPEC.plan(),
}


async def test_get_brand_persona_default(client: AsyncClient) -> None:
    response = await client.get("/api/v1/settings/brand-persona")

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["name"] == "기본"
    assert data["tone"] == "격식체"
    assert data["emoji_usage"] is False
    assert data["first_person"] == "필자"


async def test_saved_persona_is_read_back(client: AsyncClient) -> None:
    saved = await client.put("/api/v1/settings/brand-persona", json=CUSTOM)
    assert saved.json()["data"] == CUSTOM

    response = await client.get("/api/v1/settings/brand-persona")
    assert response.json()["data"] == CUSTOM


async def test_persona_is_none_until_the_user_sets_one(client: AsyncClient) -> None:
    assert UserSettings().persona is None
    await client.put("/api/v1/settings/brand-persona", json=CUSTOM)
    assert UserSettings().persona == BrandPersona(**CUSTOM)


def test_persona_reaches_the_section_prompt() -> None:
    plain = GeneratorPrompt().render_section(**SECTION)
    styled = GeneratorPrompt().render_section(**SECTION, persona=BrandPersona(**CUSTOM))
    assert "AUTHOR PERSONA" not in plain
    assert "테크 전문가 (교육자)" in styled
    assert '1인칭은 "저"' in styled
    assert "초보 개발자" in styled
