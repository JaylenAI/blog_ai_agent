import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkdownRenderer } from "../MarkdownRenderer";

vi.mock("../../../services/diagrams/mermaid", () => ({
  renderMermaid: () => Promise.resolve("<svg/>"),
}));

function html(content: string): string {
  return render(<MarkdownRenderer content={content} />).container.innerHTML;
}

describe("MarkdownRenderer", () => {
  it.each([
    ["**검색기(Retriever)**는", "<strong>검색기(Retriever)</strong>는"],
    ["**`uv run`(실행)**은", "<strong><code>uv run</code>(실행)</strong>은"],
    ["**가**와 **나(B)**를", "<strong>가</strong>와 <strong>나(B)</strong>를"],
    ["2 ** 3 ** 4", "2 ** 3 ** 4"],
    ["`**그대로**`", "<code>**그대로**</code>"],
    ["혼자 있는 **(기호", "혼자 있는 **(기호"],
  ])("reads Korean emphasis: %s", (markdown, expected) => {
    expect(html(markdown)).toContain(expected);
  });

  it("keeps ranges written with one tilde", () => {
    expect(html("섹션 7~9개, 장문 9~11개")).toContain("섹션 7~9개, 장문 9~11개");
    expect(html("~~지움~~")).toContain("<del>지움</del>");
  });

  it("shows unknown tags as text and drops handlers", () => {
    expect(html("List<String> 과 `Map<K>`")).toContain("List&lt;String&gt; 과");
    const table = html('<table><tr><td onclick="alert(1)">칸</td></tr></table>');
    expect(table).toContain("칸</td>");
    expect(table).not.toContain("onclick");
  });

  it("does not draw elements that load other pages or take input", () => {
    const result = html('<iframe src="https://e.org"></iframe><form><input></form>\n\n본문');
    expect(result).not.toContain("<iframe");
    expect(result).not.toContain("<form");
    expect(result).toContain("본문");
  });
});
