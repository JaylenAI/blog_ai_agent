"""블로그 글 주소를 다듬는다."""

import re
from urllib.parse import unquote, urlsplit

_ENCODED_LETTERS = re.compile(r"(?:%[89A-Fa-f][0-9A-Fa-f])+")
_TISTORY_HOST = "tistory.com"
_TISTORY_ADMIN = "/manage"


def readable_url(url: str) -> str:
    """%EC%9D%B8 처럼 적힌 한글을 글자로 되돌린다. %2F 같은 구분 기호는 그대로 둔다."""

    def decode(match: re.Match[str]) -> str:
        try:
            return unquote(match.group(), errors="strict")
        except UnicodeDecodeError:
            return match.group()

    return _ENCODED_LETTERS.sub(decode, url)


def post_url(url: str) -> str:
    """글 하나를 가리키는 주소만 받는다. 블로그 첫 화면이나 관리 화면 주소는 거절한다."""
    parts = urlsplit(url)
    if (parts.hostname or "").endswith(_TISTORY_HOST) and parts.path.startswith(_TISTORY_ADMIN):
        raise ValueError("관리 화면이 아니라 올린 글의 주소를 넣어 주세요")
    if parts.path in ("", "/") and not parts.query:
        raise ValueError("블로그 첫 화면이 아니라 올린 글의 주소를 넣어 주세요")
    return readable_url(url)
