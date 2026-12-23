from pathlib import Path
from unittest.mock import MagicMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.article_repo import ArticleRepository
from app.exceptions import InvalidStateError
from app.models.article import ArticleStatus
from app.schemas.article import ArticleCreate, ArticleQuery, ArticleUpdate
from app.services.article_index import ArticleIndex
from app.services.article_service import ArticleService
from app.utils.file_manager import FileManager


@pytest.fixture
def files(tmp_path: Path) -> FileManager:
    return FileManager(base_dir=tmp_path)


@pytest.fixture
def service(db_session: AsyncSession, files: FileManager) -> ArticleService:
    return _make_service(db_session, files)


def _make_service(db_session: AsyncSession, files: FileManager) -> ArticleService:
    return ArticleService(ArticleRepository(db_session), files, ArticleIndex(db_session, files))


async def test_create_article(service: ArticleService) -> None:
    article = await service.create(ArticleCreate(topic="AI란 무엇인가?"))

    assert article.id is not None
    assert article.topic == "AI란 무엇인가?"
    assert article.title == "AI란 무엇인가?"
    assert article.status == ArticleStatus.DRAFT
    assert article.slug != ""
    assert ".sisyphus/" in article.content_path


async def test_create_with_custom_title(service: ArticleService) -> None:
    article = await service.create(
        ArticleCreate(topic="AI 기초", title="나만의 제목")
    )

    assert article.title == "나만의 제목"


async def test_duplicate_slug_gets_suffix(service: ArticleService) -> None:
    a1 = await service.create(ArticleCreate(topic="같은 주제"))
    a2 = await service.create(ArticleCreate(topic="같은 주제"))

    assert a1.slug != a2.slug


async def test_slug_takes_the_first_free_number(
    service: ArticleService, files: FileManager
) -> None:
    first, second, third = [
        await service.create(ArticleCreate(topic="같은 주제")) for _ in range(3)
    ]
    assert [first.slug, second.slug, third.slug] == ["같은-주제", "같은-주제-2", "같은-주제-3"]

    # 지운 글의 번호를 다시 쓰되, 남아 있는 다른 폴더와는 섞이지 않는다.
    await service.delete(first.id)
    await service.delete(second.id)
    files.write_text("같은-주제", "final.md", "예전에 남은 글")
    assert (await service.create(ArticleCreate(topic="같은 주제"))).slug == "같은-주제-2"


async def test_slug_search_ends_when_every_number_is_taken(db_session: AsyncSession) -> None:
    fm = MagicMock(spec=FileManager)
    fm.has_article.return_value = True

    with pytest.raises(InvalidStateError, match="너무 많습니다"):
        await _make_service(db_session, fm).create(ArticleCreate(topic="같은 주제"))


async def test_get_by_id(service: ArticleService) -> None:
    created = await service.create(ArticleCreate(topic="조회 테스트"))

    found = await service.get_by_id(created.id)
    assert found is not None
    assert found.id == created.id


async def test_get_nonexistent(service: ArticleService) -> None:
    assert await service.get_by_id(9999) is None


async def test_list_all(service: ArticleService) -> None:
    await service.create(ArticleCreate(topic="주제 1"))
    await service.create(ArticleCreate(topic="주제 2"))
    await service.create(ArticleCreate(topic="주제 3"))

    found = await service.search(ArticleQuery())
    assert found.total == 3
    assert [item.topic for item in found.items] == ["주제 3", "주제 2", "주제 1"]


async def test_list_pagination(service: ArticleService) -> None:
    for i in range(5):
        await service.create(ArticleCreate(topic=f"주제 {i}"))

    found = await service.search(ArticleQuery(page=3, limit=2))
    assert found.total == 5
    assert [item.topic for item in found.items] == ["주제 0"]

    beyond = await service.search(ArticleQuery(page=9, limit=2))
    assert (beyond.total, beyond.items) == (5, [])


async def test_update(service: ArticleService) -> None:
    created = await service.create(ArticleCreate(topic="원래 주제"))

    updated = await service.update(
        created.id, ArticleUpdate(title="수정됨", category="AI")
    )
    assert updated is not None
    assert updated.title == "수정됨"
    assert updated.category == "AI"


async def test_update_nonexistent(service: ArticleService) -> None:
    result = await service.update(9999, ArticleUpdate(title="없음"))
    assert result is None


async def test_delete(service: ArticleService) -> None:
    created = await service.create(ArticleCreate(topic="삭제 대상"))

    assert await service.delete(created.id) is True
    assert await service.get_by_id(created.id) is None


async def test_delete_nonexistent(service: ArticleService) -> None:
    assert await service.delete(9999) is False
