import { describe, expect, it } from "vitest";
import { compareOutlines } from "../outline-diff";
import type { Outline } from "../run-state";

const outline = (...sections: [string, string?][]): Outline => ({
  totalWords: 0,
  sections: sections.map(([heading, point = "요점"], i) => ({
    section_number: i + 1,
    heading,
    key_points: [point],
  })),
});
const changes = (before: Outline, after: Outline) => {
  const diff = compareOutlines(before, after);
  return [diff.before.map((s) => s.change), diff.after.map((s) => s.change)];
};

describe("compareOutlines", () => {
  it("같은 제목은 자리가 밀려도 같은 섹션이다", () => {
    expect(changes(outline(["가"], ["나"]), outline(["새것"], ["가"], ["나"]))).toEqual([
      ["same", "same"],
      ["added", "same", "same"],
    ]);
  });

  it("같은 자리에서 제목이 달라지면 이름만 바뀐 것이다", () => {
    expect(changes(outline(["가"], ["나"]), outline(["가"], ["다"]))).toEqual([
      ["same", "renamed"],
      ["same", "renamed"],
    ]);
  });

  it("내용이 달라진 것과 빠진 것을 가른다", () => {
    expect(changes(outline(["가"], ["나"]), outline(["가", "다른 요점"]))).toEqual([
      ["same", "removed"],
      ["edited"],
    ]);
  });
});
