import { describe, expect, it } from "vitest";
import { readingLength } from "../reading-length";

// 서버의 시험(test_markdown_util.py)과 같은 글로 본다.
describe("readingLength", () => {
  it.each([
    ["## 제목\n\n본문 [문서](https://example.com/very/long) 끝", 13],
    ["앞\n\n![그림](images/a.svg)\n\n```python\nx = 1\n```\n\n뒤", 3],
    ["<table>\n  <tr><td>값</td><td>a < b</td></tr>\n</table>", 6],
    ["", 0],
  ])("독자가 읽는 글자만 센다: %j", (content, length) => {
    expect(readingLength(content)).toBe(length);
  });
});
