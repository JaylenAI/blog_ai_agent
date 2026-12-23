import { describe, expect, it } from "vitest";
import { compareTexts } from "../text-diff";

const lines = (count: number, name = "줄") => Array.from({ length: count }, (_, i) => `${name} ${i}`);

describe("compareTexts", () => {
  it("같으면 바뀐 곳이 없다", () => {
    expect(compareTexts("하나\n\n둘", "하나\n둘").changes).toBe(0);
  });

  it("고친 줄에서는 달라진 낱말만 가린다", () => {
    const { rows, changes } = compareTexts("이미지를 나누어 만듭니다", "이미지를 한 번에 만듭니다");
    expect(changes).toBe(1);
    const changed = rows.map((row) =>
      row.kind === "skipped" ? [] : row.parts?.filter(({ kind }) => kind !== "same"),
    );
    expect(changed).toEqual([
      [{ kind: "removed", text: "나누어" }],
      [
        { kind: "added", text: "한" },
        { kind: "added", text: " " },
        { kind: "added", text: "번에" },
      ],
    ]);
  });

  it("거의 다른 줄은 낱말로 나누지 않는다", () => {
    const { rows } = compareTexts("처음부터 끝까지 다른 문장", "전혀 관계없는 이야기");
    expect(rows).toEqual([
      { kind: "removed", text: "처음부터 끝까지 다른 문장" },
      { kind: "added", text: "전혀 관계없는 이야기" },
    ]);
  });

  it("멀리 떨어진 같은 줄은 몇 줄인지만 남긴다", () => {
    const before = lines(10);
    const { rows, removed, added } = compareTexts(before.join("\n"), [...before, "끝"].join("\n"));
    expect(rows).toEqual([
      { kind: "skipped", count: 9 },
      { kind: "same", text: "줄 9" },
      { kind: "added", text: "끝" },
    ]);
    expect([removed, added]).toEqual([0, 1]);
  });

  it("너무 길면 통째로 바뀐 것으로 본다", () => {
    const { removed, added } = compareTexts(
      lines(2_100, "앞").join("\n"),
      ["앞 5", ...lines(2_100, "뒤")].join("\n"),
    );
    expect([removed, added]).toEqual([2_100, 2_101]);
  });
});
