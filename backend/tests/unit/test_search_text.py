import pytest

from app.utils.search_text import excerpt, missing_words, to_index_text, to_match_query, words_of


def test_words_keep_plus_and_sharp() -> None:
    assert words_of("C++ 와 C#, Node.js") == ["c++", "와", "c#", "node", "js"]


def test_every_letter_starts_a_piece() -> None:
    assert to_index_text("검색어 API") == "검색 색어 어 api pi i"


@pytest.mark.parametrize(
    ("query", "match"),
    [
        (["검색"], '"검색"'),
        (["검색어"], '"검색 색어"'),
        (["js"], '"js"*'),
        (["도커", "도커", "redis"], '"도커" AND "red edi dis"'),
    ],
)
def test_match_query(query: list[str], match: str) -> None:
    assert to_match_query(query) == match


def test_missing_words_ignore_case() -> None:
    assert missing_words("Docker 입문", "docker 배포") == ["배포"]


def test_excerpt_shows_the_sentence_without_markup() -> None:
    body = "# 제목\n\n**컨테이너** 는 [가볍다](https://a.example/컨테이너).\n"
    assert excerpt(body, ["컨테이너"]) == "제목 컨테이너 는 가볍다 ."


def test_excerpt_skips_words_inside_links() -> None:
    assert excerpt("[문서](https://a.example/redis)", ["redis"]) is None
    assert excerpt('<a href="redis">문서</a>', ["redis"]) is None
    assert excerpt("본문", []) is None


def test_excerpt_keeps_the_sharp_of_c_sharp() -> None:
    assert excerpt("## 언어\n\nC# 과 자바", ["c#"]) == "언어 C# 과 자바"
