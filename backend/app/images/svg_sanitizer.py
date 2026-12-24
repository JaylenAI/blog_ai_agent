"""모델이 보낸 글자에서 SVG 를 꺼내 허용한 태그와 속성만 남긴다.

본문에는 외부 자료가 섞이므로 그림에도 무엇이든 들어올 수 있다. 막을 것을 고르지 않고
그리는 데 필요한 것만 적는다. 문법이 깨진 SVG 는 브라우저도 그리지 못하므로 실패로 본다.
"""

import re
from html.entities import html5
from xml.etree import ElementTree

SVG_NS = "http://www.w3.org/2000/svg"
_XLINK_HREF = "{http://www.w3.org/1999/xlink}href"

_SVG_BLOCK = re.compile(r"<svg\b.*</svg\s*>", re.DOTALL | re.IGNORECASE)
_ENTITY = re.compile(r"&(?:(#\d+|#x[0-9a-fA-F]+|\w+);)?")
_XML_ENTITIES = {"amp", "lt", "gt", "quot", "apos"}

_SHAPES = {"path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "use"}
_TAGS = _SHAPES | {
    *("svg", "g", "defs", "symbol", "title", "desc", "tspan", "textPath", "style", "marker"),
    *("linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "filter"),
    *("feGaussianBlur", "feOffset", "feBlend", "feColorMatrix", "feComposite", "feFlood"),
    *("feMerge", "feMergeNode", "feDropShadow", "feMorphology", "feComponentTransfer"),
    *("feFuncR", "feFuncG", "feFuncB", "feFuncA"),
}
_ATTRIBUTE = re.compile(r"^(?!on)[a-zA-Z][\w-]*$")
_UNSAFE_CSS = re.compile(
    r"@import|javascript:|expression\s*\(|\\|url\(\s*['\"]?(?!#)", re.IGNORECASE
)

ElementTree.register_namespace("", SVG_NS)


class InvalidSvgError(ValueError):
    pass


def extract_svg(text: str) -> str:
    match = _SVG_BLOCK.search(text)
    if match is None:
        raise InvalidSvgError("응답에 SVG 가 없습니다")
    try:
        root = ElementTree.fromstring(_ENTITY.sub(_to_xml_entity, match.group(0)))
    except ElementTree.ParseError as e:
        raise InvalidSvgError(f"SVG 문법이 깨졌습니다: {e}") from e
    _clean(root)
    if not any(_name(node) in _SHAPES for node in root.iter()):
        raise InvalidSvgError("SVG 에 그려진 것이 없습니다")
    return ElementTree.tostring(root, encoding="unicode")


def _clean(node: ElementTree.Element) -> None:
    node.tag = f"{{{SVG_NS}}}{_name(node)}"
    if _XLINK_HREF in node.attrib:
        node.set("href", node.attrib[_XLINK_HREF])
    node.attrib = {key: value for key, value in node.attrib.items() if _is_safe(key, value)}
    if _name(node) == "style" and _UNSAFE_CSS.search(node.text or ""):
        node.text = ""
    for child in list(node):
        if _name(child) in _TAGS:
            _clean(child)
        else:
            _remove(node, child)


def _remove(parent: ElementTree.Element, child: ElementTree.Element) -> None:
    """지우는 태그 뒤에 이어지던 글자는 남긴다."""
    index = list(parent).index(child)
    if child.tail:
        if index:
            parent[index - 1].tail = (parent[index - 1].tail or "") + child.tail
        else:
            parent.text = (parent.text or "") + child.tail
    parent.remove(child)


def _is_safe(key: str, value: str) -> bool:
    if key == "href":
        return value.startswith("#")
    return bool(_ATTRIBUTE.match(key)) and not _UNSAFE_CSS.search(value)


def _name(node: ElementTree.Element) -> str:
    """SVG 가 아닌 이름 공간의 태그는 이름이 맞아도 허용 목록에 걸리지 않게 한다."""
    if not isinstance(node.tag, str):
        return ""
    namespace, _, name = node.tag.rpartition("}")
    return name if namespace in ("", f"{{{SVG_NS}") else ""


def _to_xml_entity(match: re.Match[str]) -> str:
    """&nbsp; 처럼 HTML 에만 있는 이름은 글자로, 혼자 있는 & 는 &amp; 로 바꾼다."""
    name = match.group(1)
    if name is None:
        return "&amp;"
    if name in _XML_ENTITIES or name.startswith("#"):
        return match.group(0)
    return html5.get(f"{name};", f"&amp;{name};")
