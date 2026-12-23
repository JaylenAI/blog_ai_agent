interface MarkupNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: MarkupNode[];
}

/** 본문에 HTML 로 쓸 수 있는 태그. 서버의 발행용 변환(html_sanitizer.py)과 같은 목록이다. */
const ALLOWED_TAGS = new Set(
  (
    "p div span h1 h2 h3 h4 h5 h6 blockquote pre code strong b em i u s del ins sub sup mark small " +
    "kbd ul ol li dl dt dd a figure figcaption details summary table caption colgroup col thead " +
    "tbody tfoot tr th td center br hr img"
  ).split(" "),
);

/** 다른 페이지를 끌어오거나 실행 · 입력을 받는 태그. 내용까지 통째로 뺀다. */
export const BLOCKED_ELEMENTS = [
  ..."script style iframe object embed noscript template svg math".split(" "),
  ..."form button select textarea video audio link meta base".split(" "),
];

const SINGLE_TAG = /^<\/?([a-zA-Z][\w-]*)[^<>]*>$/;

/** `List<String>` 의 `<String>` 은 태그가 아니라 글자다. 모르는 태그는 글자로 보여 준다. */
export function remarkUnknownTags() {
  return (tree: MarkupNode): void =>
    walk(tree, (node) => {
      const name = node.type === "html" ? SINGLE_TAG.exec(node.value?.trim() ?? "")?.[1] : undefined;
      if (!name) return;
      const tag = name.toLowerCase();
      if (!ALLOWED_TAGS.has(tag) && !BLOCKED_ELEMENTS.includes(tag)) node.type = "text";
    });
}

/** onclick 같은 실행 속성을 뺀다. */
export function rehypeDropHandlers() {
  return (tree: MarkupNode): void =>
    walk(tree, (node) => {
      if (!node.properties) return;
      node.properties = Object.fromEntries(
        Object.entries(node.properties).filter(([name]) => !/^on/i.test(name)),
      );
    });
}

function walk(node: MarkupNode, visit: (node: MarkupNode) => void): void {
  visit(node);
  node.children?.forEach((child) => walk(child, visit));
}
