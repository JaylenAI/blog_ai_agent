"""글을 짧은 조각으로 잘라 색인하고, 같은 방법으로 자른 검색어로 찾는다.

SQLite 의 trigram 색인은 세 글자부터 찾는다. 한국어 검색어는 「검색」처럼 두 글자가
흔해서 직접 자른다. 한글은 두 글자, 영문과 숫자는 세 글자씩 자르고, 모든 글자가 조각
하나의 첫 글자가 되게 한다(「검색어」→ 검색 · 색어 · 어). 그래서 낱말 중간도 찾고,
낱말 두 개에 걸쳐 잘못 이어지지도 않는다.
"""

import re
import unicodedata
from collections.abc import Iterable

# C++ 와 C# 을 C 와 구분한다. FTS5 토크나이저의 tokenchars 와 같아야 한다.
_WORD = re.compile(r"[^\W_]+[+#]*")
_ASCII_PIECE = 3
_OTHER_PIECE = 2

# 제목 표시(#)는 줄 앞에서만 걷어 낸다. C# 의 # 은 글자다.
_MARKUP = re.compile(
    r"<[^>]*>|!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)|^#+\s|[*`>|\[\]~]+", re.MULTILINE
)
# 여기서 끝나면 링크 주소나 HTML 태그의 한가운데다.
_INSIDE_MARKUP = re.compile(r"\]\([^)]*$|<[a-zA-Z/!][^>]*$")
_SPACES = re.compile(r"\s+")
EXCERPT_BEFORE = 30
EXCERPT_LENGTH = 120
# 기호를 걷어 내면 줄어드므로 넉넉히 떼어 온다.
_WINDOW = 4


def words_of(text: str) -> list[str]:
    return _WORD.findall(unicodedata.normalize("NFKC", text).lower())


def to_index_text(text: str) -> str:
    return " ".join(_piece(word, i) for word in words_of(text) for i in range(len(word)))


def _piece(word: str, start: int) -> str:
    size = _ASCII_PIECE if word[start].isascii() else _OTHER_PIECE
    return word[start : start + size]


def to_match_query(words: Iterable[str]) -> str:
    """낱말을 모두 담은 글을 찾는 FTS5 의 MATCH 식."""
    return " AND ".join(_term(word) for word in dict.fromkeys(words))


def _term(word: str) -> str:
    """낱말의 조각이 이어서 나오는 자리."""
    pieces: list[str] = []
    for start in range(len(word)):
        pieces.append(_piece(word, start))
        if start + len(pieces[-1]) == len(word):
            break
    # 검색어가 끝나 조각이 덜 찼으면, 본문에서는 그 글자로 시작하는 더 긴 조각이다.
    whole = len(pieces[-1]) == (_ASCII_PIECE if pieces[-1][0].isascii() else _OTHER_PIECE)
    return f'"{" ".join(pieces)}"' + ("" if whole else "*")


def missing_words(text: str, query: str) -> list[str]:
    """검색어의 낱말 가운데 text 에 없는 것."""
    lowered = unicodedata.normalize("NFKC", text).lower()
    return [word for word in words_of(query) if word not in lowered]


def excerpt(markdown: str, words: Iterable[str]) -> str | None:
    """가장 긴 낱말이 처음 나오는 자리의 앞뒤 문장. 마크다운 기호는 걷어 낸다."""
    word = max(words, key=len, default="")
    if not word:
        return None
    text = unicodedata.normalize("NFKC", markdown)
    pattern = re.compile(re.escape(word), re.IGNORECASE)
    for found in pattern.finditer(text):
        left = max(0, found.start() - EXCERPT_BEFORE * _WINDOW)
        if _INSIDE_MARKUP.search(text[left : found.start()]):
            continue
        right = found.end() + EXCERPT_LENGTH * _WINDOW
        head, tail = _plain(text[left : found.start()]), _plain(text[found.start() : right])
        before = head[-EXCERPT_BEFORE:]
        after = tail[: EXCERPT_LENGTH - len(before)]
        starts = left == 0 and len(before) == len(head)
        ends = right >= len(text) and len(after) == len(tail)
        return ("" if starts else "…") + (before + after).strip() + ("" if ends else "…")
    return None


def _plain(markdown: str) -> str:
    return _SPACES.sub(" ", _MARKUP.sub(" ", markdown))
