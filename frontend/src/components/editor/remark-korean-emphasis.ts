interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
}

const MARK = "**";

/**
 * 표준 마크다운은 `**검색기(Retriever)**는` 처럼 닫는 기호 앞이 괄호이고 뒤에 조사가 붙으면
 * 강조로 읽지 않는다. 해석이 끝난 뒤 글자로 남은 `**` 를 짝지어 굵게 만든다.
 */
export function remarkKoreanEmphasis() {
  return (tree: MdNode): void => visit(tree);
}

function visit(node: MdNode): void {
  if (!node.children) return;
  if (node.children.some((child) => child.type === "text" && child.value?.includes(MARK))) {
    node.children = pairMarks(node.children);
  }
  node.children.forEach(visit);
}

function pairMarks(children: MdNode[]): MdNode[] {
  const tokens = children.flatMap(splitAtMarks);
  const result: MdNode[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    const end = isMark(token) ? tokens.findIndex((t, k) => k > i + 1 && isMark(t)) : -1;
    const inner = end > 0 ? tokens.slice(i + 1, end) : [];
    if (inner.length > 0 && isTight(inner)) {
      result.push({ type: "strong", children: inner });
      i = end;
    } else {
      result.push(isMark(token) ? { type: "text", value: MARK } : token);
    }
  }
  return result;
}

function splitAtMarks(node: MdNode): MdNode[] {
  if (node.type !== "text" || !node.value?.includes(MARK)) return [node];
  return node.value
    .split(MARK)
    .flatMap((value, i) => [
      ...(i > 0 ? [{ type: "mark" }] : []),
      ...(value ? [{ type: "text", value }] : []),
    ]);
}

function isMark(node: MdNode): boolean {
  return node.type === "mark";
}

/** 기호 바로 안쪽이 빈칸이면 강조가 아니다. */
function isTight(inner: MdNode[]): boolean {
  const first = inner[0];
  const last = inner[inner.length - 1];
  return !/^\s/.test(first?.value ?? "") && !/\s$/.test(last?.value ?? "");
}
