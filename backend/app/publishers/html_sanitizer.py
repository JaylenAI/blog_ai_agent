"""허용한 태그와 속성만 남기고, 스킨이 꾸며 주지 않는 요소에 인라인 스타일을 입힌다.

본문은 모델이 쓰고 외부 자료가 섞이므로 무엇이든 들어올 수 있다. 막을 것을 고르지 않고
허용할 것만 적는다. 모르는 태그는 지우지 않고 글자로 보여 준다 — List<String> 같은 설명이
사라지지 않게 하기 위해서다.
"""

import re
from collections.abc import Callable
from html import escape
from html.parser import HTMLParser

# 그림 주소를 바꾼다. None 이면 그림 대신 자리 표시를 넣는다.
ImageSource = Callable[[str], str | None]

_VOID = {"br", "hr", "img", "col"}
_TAGS = _VOID | {
    *("p", "div", "span", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "code"),
    *("strong", "b", "em", "i", "u", "s", "del", "ins", "sub", "sup", "mark", "small", "kbd"),
    *("ul", "ol", "li", "dl", "dt", "dd", "a", "figure", "figcaption", "details", "summary"),
    *("table", "caption", "colgroup", "thead", "tbody", "tfoot", "tr", "th", "td", "center"),
}
_DROP_WITH_CONTENT = {
    *("script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math"),
    *("form", "button", "select", "textarea", "video", "audio", "title", "head"),
}
_COMMON_ATTRS = {"class", "id", "title", "style"}
_ATTRS = {
    "a": {"href", "target", "rel"},
    "img": {"src", "alt", "width", "height", "loading"},
    "td": {"colspan", "rowspan", "align", "valign", "width"},
    "th": {"colspan", "rowspan", "align", "valign", "width", "scope"},
    "table": {"border", "cellpadding", "cellspacing", "width"},
    "col": {"span", "width"},
    "ol": {"start", "type"},
    "details": {"open"},
}
_STYLE_PROPERTY = re.compile(
    r"^(?:color|background(?:-color)?|text-(?:align|decoration)|vertical-align|line-height"
    r"|(?:min-|max-)?(?:width|height)|(?:padding|margin)(?:-(?:top|right|bottom|left))?"
    r"|border(?:-(?:top|right|bottom|left|color|style|width|radius|collapse|spacing))*"
    r"|font-(?:weight|style|size)|white-space|word-break|overflow(?:-[xy])?|display|list-style)$"
)
_STYLE_VALUE = re.compile(r"^[\w\s#%.,()\-!]+$")
_STYLE_CALL = re.compile(r"(\w[\w-]*)\s*\(")
_STYLE_FUNCTIONS = {"rgb", "rgba", "hsl", "hsla", "calc"}
_LINK_URL = re.compile(r"^(?:https?:|mailto:|#|/|\.{0,2}/|[^:]*$)", re.IGNORECASE)
_IMAGE_URL = re.compile(
    r"^(?:https?:|data:image/(?:png|jpeg|gif|webp|svg\+xml);base64,|[^:]*$)", re.IGNORECASE
)

_CELL_STYLE = {"border": "1px solid #ddd", "padding": "10px"}
_DEFAULT_STYLES: dict[str, dict[str, str]] = {
    "table": {"border-collapse": "collapse", "width": "100%"},
    "th": {**_CELL_STYLE, "background": "#f5f5f5", "text-align": "left"},
    "td": _CELL_STYLE,
    "img": {"max-width": "100%", "height": "auto"},
    "figure": {"margin": "24px 0", "text-align": "center"},
    "figcaption": {"margin-top": "8px", "color": "#666", "font-size": "14px"},
}
_TABLE_WRAPPER_STYLE = "margin: 24px 0; overflow-x: auto;"
_PLACEHOLDER_STYLE = (
    "margin: 24px 0; padding: 24px; border: 2px dashed #bbb; color: #666; text-align: center;"
)


def sanitize_html(html: str, *, image_source: ImageSource | None = None) -> str:
    parser = _Sanitizer(image_source or (lambda src: src))
    parser.feed(html)
    parser.close()
    return parser.result()


class _Sanitizer(HTMLParser):
    def __init__(self, image_source: ImageSource) -> None:
        super().__init__(convert_charrefs=True)
        self._image_source = image_source
        self._out: list[str] = []
        self._open: list[str] = []
        self._dropping: list[str] = []
        self._row_has_background = False

    def result(self) -> str:
        while self._open:
            self._close_last()
        return "".join(self._out)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _DROP_WITH_CONTENT:
            self._dropping.append(tag)
        if self._dropping:
            return
        if tag not in _TAGS:
            self._out.append(escape(self.get_starttag_text() or "", quote=False))
            return
        values = {name: value or "" for name, value in attrs}
        if tag == "img":
            self._out.append(self._image(values))
            return
        if tag == "table":
            self._out.append(f'<div style="{_TABLE_WRAPPER_STYLE}">')
        if tag == "tr":
            self._row_has_background = "background" in values.get("style", "")
        plain = tag == "th" and self._row_has_background
        self._out.append(f"<{tag}{_attributes(tag, values, keep_background=plain)}>")
        if tag not in _VOID:
            self._open.append(tag)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _DROP_WITH_CONTENT:
            return
        self.handle_starttag(tag, attrs)
        if tag in self._open and tag not in _VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        if self._dropping:
            if tag == self._dropping[-1]:
                self._dropping.pop()
            return
        if tag in _VOID or tag in _DROP_WITH_CONTENT:
            return
        if tag not in _TAGS:
            self._out.append(escape(f"</{tag}>", quote=False))
            return
        if tag not in self._open:
            return
        while self._close_last() != tag:
            pass

    def handle_data(self, data: str) -> None:
        if not self._dropping:
            self._out.append(escape(data, quote=False))

    def _close_last(self) -> str:
        tag = self._open.pop()
        self._out.append(f"</{tag}>" + ("</div>" if tag == "table" else ""))
        return tag

    def _image(self, values: dict[str, str]) -> str:
        original = values.get("src", "")
        src = self._image_source(original) if _IMAGE_URL.match(original) else ""
        if src is None:
            alt = values.get("alt") or "설명 없음"
            return (
                f'<span style="display: block; {_PLACEHOLDER_STYLE}">'
                f"[그림 자리] {escape(original.rsplit('/', 1)[-1])} — {escape(alt)}</span>"
            )
        if not src:
            return ""
        return f"<img{_attributes('img', {**values, 'src': src})}>"


def _attributes(tag: str, values: dict[str, str], *, keep_background: bool = False) -> str:
    allowed = _COMMON_ATTRS | _ATTRS.get(tag, set())
    kept: dict[str, str] = {}
    for name, value in values.items():
        if name not in allowed:
            continue
        if name == "href" and not _LINK_URL.match(value.strip()):
            continue
        if name != "style":
            kept[name] = value
    # 기본값을 먼저 두고 글이 정한 값으로 덮는다. 줄에 바탕색이 있으면 칸이 가리지 않는다.
    style = {**_DEFAULT_STYLES.get(tag, {}), **_clean_style(values.get("style", ""))}
    if keep_background and "background" not in values.get("style", ""):
        style.pop("background", None)
    if style:
        kept["style"] = " ".join(f"{name}: {value};" for name, value in style.items())
    return "".join(f' {name}="{escape(value)}"' for name, value in kept.items())


def _clean_style(style: str) -> dict[str, str]:
    kept: dict[str, str] = {}
    for rule in style.split(";"):
        name, _, value = rule.partition(":")
        name, value = name.strip().lower(), value.strip()
        calls = {c.lower() for c in _STYLE_CALL.findall(value)}
        if _STYLE_PROPERTY.match(name) and _STYLE_VALUE.match(value) and calls <= _STYLE_FUNCTIONS:
            kept[name] = value
    return kept
