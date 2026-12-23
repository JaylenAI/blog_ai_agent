"""마크다운을 HTML 로 바꾼다.

블로그 글이 쓰는 문법(제목 · 문단 · 목록 · 인용 · 표 · 코드 · 그림 · HTML 블록)만 다룬다.
본문에 섞인 HTML 태그는 그대로 내보내므로, 결과는 반드시 html_sanitizer 를 거쳐야 한다.
"""

import re
from collections.abc import Callable
from html import escape
from itertools import pairwise

from app.publishers.markdown_inline import render_inline

# 코드 블록을 그림으로 바꿔 주는 함수. 바꿀 것이 없으면 None.
CodeRenderer = Callable[[str, str], str | None]

_FENCE = re.compile(r"^( *)(`{3,}|~{3,})\s*([^\s`]*)[^`]*$")
_HEADING = re.compile(r"^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$")
_RULE = re.compile(r"^ {0,3}([-*_])(?:\s*\1){2,}\s*$")
_LIST_ITEM = re.compile(r"^( *)([-*+]|\d{1,9}[.)])(?: +|$)(.*)$")
_TASK = re.compile(r"^\[([ xX])\]\s+")
_TABLE_RULE = re.compile(r"^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$")
_IMAGE_LINE = re.compile(r"^!\[([^\]]*)\]\((\S+?)(?:\s+\"[^\"]*\")?\)$")
_CAPTION = re.compile(r"^\*(그림.+)\*$")
_HTML_BLOCK = re.compile(
    r"^ *</?(table|caption|colgroup|col|thead|tbody|tfoot|tr|th|td|div|section|figure|figcaption"
    r"|details|summary|ul|ol|li|dl|dt|dd|p|blockquote|h[1-6]|hr|img|br|center|iframe|video|audio"
    r"|pre|script|style|!--)(?!\w)",
    re.IGNORECASE,
)
# 빈 줄이 있어도 닫는 표시가 나올 때까지 한 덩어리로 읽는 것들.
_VERBATIM_ENDS = {"pre": "</pre>", "script": "</script>", "style": "</style>", "!--": "-->"}


class MarkdownBlocks:
    def __init__(self, render_code: CodeRenderer | None = None) -> None:
        self._render_code = render_code

    def render(self, content: str) -> str:
        return "\n".join(self._blocks(content.expandtabs(4).splitlines()))

    def _blocks(self, lines: list[str]) -> list[str]:
        out: list[str] = []
        i = 0
        while i < len(lines):
            line = lines[i]
            if not line.strip():
                i += 1
                continue
            for read in (
                self._code,
                self._heading_or_rule,
                self._quote,
                self._list,
                self._table,
                self._html,
                self._figure,
            ):
                if found := read(lines, i):
                    html, i = found
                    out.append(html)
                    break
            else:
                html, i = self._paragraph(lines, i)
                out.append(html)
        return out

    def _code(self, lines: list[str], i: int) -> tuple[str, int] | None:
        opening = _FENCE.match(lines[i])
        if not opening:
            return None
        indent, fence, lang = len(opening[1]), opening[2], opening[3]
        closing = re.compile(rf"^ *{re.escape(fence[0])}{{{len(fence)},}}\s*$")
        body: list[str] = []
        i += 1
        while i < len(lines) and not closing.match(lines[i]):
            line = lines[i]
            body.append(line[min(indent, len(line) - len(line.lstrip(" "))) :])
            i += 1
        code = "\n".join(body)
        drawn = self._render_code(lang.lower(), code) if self._render_code else None
        if drawn is None:
            attr = f' class="language-{escape(lang)}"' if lang and lang != "mermaid" else ""
            drawn = f"<pre><code{attr}>{escape(code)}</code></pre>"
        return drawn, i + 1

    def _heading_or_rule(self, lines: list[str], i: int) -> tuple[str, int] | None:
        if heading := _HEADING.match(lines[i]):
            level = len(heading[1])
            return f"<h{level}>{render_inline(heading[2])}</h{level}>", i + 1
        if _RULE.match(lines[i]):
            return "<hr>", i + 1
        return None

    def _quote(self, lines: list[str], i: int) -> tuple[str, int] | None:
        if not lines[i].lstrip().startswith(">"):
            return None
        inner: list[str] = []
        while i < len(lines) and lines[i].strip():
            stripped = lines[i].lstrip()
            if stripped.startswith(">"):
                inner.append(re.sub(r"^> ?", "", stripped))
            elif self._starts_block(lines, i):
                break
            else:
                inner.append(stripped)
            i += 1
        return "<blockquote>" + "\n".join(self._blocks(inner)) + "</blockquote>", i

    def _list(self, lines: list[str], i: int) -> tuple[str, int] | None:
        first = _LIST_ITEM.match(lines[i])
        if not first:
            return None
        base, ordered = len(first[1]), first[2][-1] in ".)"
        items: list[tuple[list[str], bool]] = []
        while i < len(lines):
            item = _LIST_ITEM.match(lines[i])
            if not item or len(item[1]) > base + 1 or (item[2][-1] in ".)") != ordered:
                break
            if len(item[1]) < base or _RULE.match(lines[i]):
                break
            body, i, loose = self._list_item(lines, i, item, base)
            items.append((body, loose))
        loose = any(is_loose for _, is_loose in items)
        tag = "ol" if ordered else "ul"
        number = int(first[2][:-1]) if ordered else 1
        start = f' start="{number}"' if number != 1 else ""
        rows = "\n".join(f"<li>{self._item_html(body, loose)}</li>" for body, _ in items)
        return f"<{tag}{start}>\n{rows}\n</{tag}>", i

    def _list_item(
        self, lines: list[str], i: int, item: re.Match[str], base: int
    ) -> tuple[list[str], int, bool]:
        """항목 하나에 딸린 줄을 모은다. 표시 기호보다 더 들여 쓴 줄은 항목 안의 내용이다."""
        body = [item[3]]
        loose = False
        i += 1
        while i < len(lines):
            line = lines[i]
            if not line.strip():
                following = next((x for x in lines[i + 1 :] if x.strip()), "")
                indent = len(following) - len(following.lstrip(" "))
                same_list = _LIST_ITEM.match(following)
                if indent <= base + 1:
                    if same_list and indent >= base and not _RULE.match(following):
                        loose = True
                        i += 1
                    break
                body.append("")
                i += 1
                continue
            indent = len(line) - len(line.lstrip(" "))
            if indent <= base + 1 and (_LIST_ITEM.match(line) or self._starts_block(lines, i)):
                break
            body.append(line)
            i += 1
        nested = [len(x) - len(x.lstrip(" ")) for x in body[1:] if x.strip()]
        cut = min(nested, default=0)
        body = [body[0], *(x[cut:] for x in body[1:])]
        # 빈 줄 뒤에 이 항목의 문단이 이어질 때만 벌린다. 안쪽 목록의 빈 줄은 안쪽 일이다.
        loose = loose or any(
            not before and after[:1] not in ("", " ") and not _LIST_ITEM.match(after)
            for before, after in pairwise(body)
        )
        return body, i, loose

    def _item_html(self, body: list[str], loose: bool) -> str:
        mark = ""
        if task := _TASK.match(body[0]):
            mark = "☑ " if task[1] in "xX" else "☐ "
            body = [body[0][task.end() :], *body[1:]]
        html = "\n".join(self._blocks(body))
        if not loose:
            html = re.sub(r"^<p>(.*?)</p>", r"\1", html, count=1, flags=re.DOTALL)
        return mark + html

    def _table(self, lines: list[str], i: int) -> tuple[str, int] | None:
        if "|" not in lines[i] or i + 1 >= len(lines) or not _TABLE_RULE.match(lines[i + 1]):
            return None
        header, rule = _cells(lines[i]), _cells(lines[i + 1])
        if len(header) != len(rule):
            return None
        align = [_alignment(cell) for cell in rule]
        rows = []
        i += 2
        while i < len(lines) and "|" in lines[i] and lines[i].strip():
            rows.append((_cells(lines[i]) + [""] * len(header))[: len(header)])
            i += 1
        head = _row("th", header, align)
        body = "\n".join(_row("td", row, align) for row in rows)
        return f"<table>\n<thead>\n{head}\n</thead>\n<tbody>\n{body}\n</tbody>\n</table>", i

    def _html(self, lines: list[str], i: int) -> tuple[str, int] | None:
        """HTML 덩어리는 빈 줄에서 끝난다. 그 뒤는 표 안이라도 다시 마크다운으로 읽는다."""
        opening = _HTML_BLOCK.match(lines[i])
        if not opening:
            return None
        ending = _VERBATIM_ENDS.get(opening[1].lower())
        end = i
        while end < len(lines):
            if ending and ending in lines[end].lower():
                end += 1
                break
            if not ending and not lines[end].strip():
                break
            end += 1
        return "\n".join(lines[i:end]), end

    def _figure(self, lines: list[str], i: int) -> tuple[str, int] | None:
        if caption := _CAPTION.match(lines[i].strip()):
            text = render_inline(caption[1])
            return f'<p class="image-caption"><em>{text}</em></p>', i + 1
        image = _IMAGE_LINE.match(lines[i].strip())
        if not image:
            return None
        html = f'<img src="{escape(image[2])}" alt="{escape(image[1])}" loading="lazy">'
        following = next((k for k in range(i + 1, len(lines)) if lines[k].strip()), None)
        i += 1
        if following is not None and (caption := _CAPTION.match(lines[following].strip())):
            html += f"<figcaption>{render_inline(caption[1])}</figcaption>"
            i = following + 1
        return f"<figure>{html}</figure>", i

    def _paragraph(self, lines: list[str], i: int) -> tuple[str, int]:
        text = [lines[i].strip(" ") if not lines[i].endswith("  ") else lines[i].lstrip()]
        i += 1
        while i < len(lines) and lines[i].strip() and not self._starts_block(lines, i):
            text.append(lines[i].lstrip())
            i += 1
        return f"<p>{render_inline('\n'.join(text).rstrip())}</p>", i

    def _starts_block(self, lines: list[str], i: int) -> bool:
        line = lines[i]
        item = _LIST_ITEM.match(line)
        return bool(
            _FENCE.match(line)
            or _HEADING.match(line)
            or _RULE.match(line)
            or line.lstrip().startswith(">")
            or (item and item[3])
            or _HTML_BLOCK.match(line)
            or _IMAGE_LINE.match(line.strip())
        )


def _cells(line: str) -> list[str]:
    text = line.strip().removeprefix("|")
    if text.endswith("|") and not text.endswith("\\|"):
        text = text[:-1]
    cells, current, in_code = [], "", False
    for k, ch in enumerate(text):
        if ch == "`":
            in_code = not in_code
        if ch == "|" and not in_code and (k == 0 or text[k - 1] != "\\"):
            cells.append(current)
            current = ""
        else:
            current += ch
    cells.append(current)
    return [cell.strip().replace("\\|", "|") for cell in cells]


def _alignment(rule: str) -> str:
    if rule.startswith(":") and rule.endswith(":"):
        return "center"
    return "right" if rule.endswith(":") else ""


def _row(tag: str, cells: list[str], align: list[str]) -> str:
    html = "".join(
        f"<{tag}{f' style="text-align: {a};"' if a else ''}>{render_inline(cell)}</{tag}>"
        for cell, a in zip(cells, align, strict=True)
    )
    return f"<tr>{html}</tr>"
