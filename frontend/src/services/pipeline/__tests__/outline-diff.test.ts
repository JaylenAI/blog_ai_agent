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

  it("제목을 통째로 바꿔도 요점이 같으면 이름만 바뀐 것이다", () => {
    expect(changes(outline(["가"], ["나"]), outline(["가"], ["다"]))).toEqual([
      ["same", "renamed"],
      ["same", "renamed"],
    ]);
  });

  it("섹션을 나누거나 합치면 닮은 것끼리 잇고 나머지는 추가와 빠짐이다", () => {
    const before = outline(
      ["운영 방법: 설정, 체크포인트, 백업", "PRAGMA 설정"],
      ["활용 사례: 언제 켜고 언제 피할까", "단일 서버"],
      ["한눈에 비교: 롤백 저널 vs WAL", "차이를 표로"],
    );
    const after = outline(
      ["운영 방법: 설정, 트랜잭션, 체크포인트", "쓰기 원칙"],
      ["백업: 안전하게 복사하는 방법", "Backup API"],
      ["활용 사례와 한눈에 비교: 언제 켜고 언제 피할까", "웹 앱"],
    );
    expect(changes(before, after)).toEqual([
      ["renamed", "renamed", "removed"],
      ["renamed", "added", "renamed"],
    ]);
  });

  it("내용이 달라진 것과 빠진 것을 가른다", () => {
    expect(changes(outline(["가"], ["나"]), outline(["가", "다른 요점"]))).toEqual([
      ["same", "removed"],
      ["edited"],
    ]);
  });
});
