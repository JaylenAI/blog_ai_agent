"""문장 안의 마크다운(강조 · 코드 · 링크 · 그림)을 HTML 로 바꾼다."""

import re
from html import escape

_CODE = re.compile(r"(`+)(.+?)(?<!`)\1(?!`)", re.DOTALL)
_ESCAPED = re.compile(r"\\([\\`*_{}\[\]()#+\-.!|~<>])")
_IMAGE = re.compile(r"!\[([^\]]{0,1000})\]\((\S+?)(?:\s+\"[^\"]*\")?\)")
_LINK = re.compile(
    r"\[([^\[\]]{1,1000})\]"
    r"\(<?((?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+\"([^\"]*)\")?\)"
)
_AUTOLINK = re.compile(r"<(https?://[^\s<>]+)>")
_BARE_URL = re.compile(r"(?<![\w\"'=/>])(https?://[^\s<>\"'`]*[^\s<>\"'`.,:;!?)\]}])")
_TAG = re.compile(r"</?[a-zA-Z][^<>]*>")
_LOOSE_AMP = re.compile(r"&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);)")
# 짝이 없는 기호가 이어져도 끝까지 훑지 않도록 길이에 상한을 둔다.
# 한글은 닫는 기호 바로 뒤에 조사가 붙는다(**검색기(Retriever)**는). 뒤 글자를 따지지 않는다.
_EMPHASIS = (
    (re.compile(r"\*\*(?=\S)(.{1,1000}?)(?<=\S)\*\*", re.DOTALL), "strong"),
    (re.compile(r"(?<!\w)__(?=\S)(.{1,1000}?)(?<=\S)__(?!\w)", re.DOTALL), "strong"),
    (re.compile(r"\*(?=[^\s*])(.{1,1000}?)(?<=[^\s*])\*", re.DOTALL), "em"),
    (re.compile(r"(?<!\w)_(?=[^\s_])(.{1,1000}?)(?<=[^\s_])_(?!\w)", re.DOTALL), "em"),
    (re.compile(r"~~(?=\S)(.{1,1000}?)(?<=\S)~~", re.DOTALL), "del"),
)
_HOLD = re.compile("\x00(\\d+)\x00")


def render_inline(text: str) -> str:
    """강조 기호로 읽히면 안 되는 조각은 먼저 떼어 두었다가 마지막에 되돌린다."""
    held: list[str] = []

    def hold(html: str) -> str:
        held.append(html)
        return f"\x00{len(held) - 1}\x00"

    def link(match: re.Match[str]) -> str:
        title = f' title="{escape(match[3])}"' if match[3] else ""
        return hold(f'<a href="{escape(match[2])}"{title}>') + match[1] + hold("</a>")

    text = text.replace("\x00", "")
    text = _CODE.sub(lambda m: hold(f"<code>{escape(_code_text(m[2]))}</code>"), text)
    text = _ESCAPED.sub(lambda m: hold(escape(m[1])), text)
    text = _IMAGE.sub(
        lambda m: hold(f'<img src="{escape(m[2])}" alt="{escape(m[1])}" loading="lazy">'), text
    )
    text = _LINK.sub(link, text)
    text = _AUTOLINK.sub(lambda m: hold(_anchor(m[1])), text)
    text = _TAG.sub(lambda m: hold(m[0]), text)
    text = _BARE_URL.sub(lambda m: hold(_anchor(m[1])), text)
    text = _LOOSE_AMP.sub("&amp;", text).replace("<", "&lt;").replace(">", "&gt;")
    for pattern, tag in _EMPHASIS:
        text = pattern.sub(rf"<{tag}>\1</{tag}>", text)
    text = re.sub(r"(?: {2,}|\\)\n", "<br>\n", text)
    while _HOLD.search(text):
        text = _HOLD.sub(lambda m: held[int(m[1])], text)
    return text


def _anchor(url: str) -> str:
    return f'<a href="{escape(url)}">{escape(url)}</a>'


def _code_text(code: str) -> str:
    code = code.replace("\n", " ")
    padded = code.startswith(" ") and code.endswith(" ") and code.strip()
    return code[1:-1] if padded else code
