import { describe, expect, it } from "vitest";
import { formatPlace, isRefinement, parsePlace } from "../place";

describe("place", () => {
  it.each([
    "",
    "?article=12",
    "?panel=settings",
    "?article=12&panel=style-guide",
    "?view=library&q=react&sort=name&status=draft&status=failed&page=3",
    "?view=runs&status=failed&page=2",
    "?view=runs&panel=settings",
  ])(
    "%s 는 읽고 다시 적어도 같다",
    (search) => expect(formatPlace(parsePlace(search))).toBe(search),
  );

  it.each(["?article=abc", "?article=-1", "?article=1.5", "?panel=toString", "?other=1"])(
    "%s 처럼 모르는 값은 버린다",
    (search) => expect(formatPlace(parsePlace(search))).toBe(""),
  );

  it("목록의 모르는 조건은 버리고 목록은 연다", () => {
    const search = "?view=library&status=zzz&sort=zzz&page=0";
    expect(formatPlace(parsePlace(search))).toBe("?view=library");
  });

  it("같은 목록에서 조건만 바꾼 것을 가려낸다", () => {
    const library = parsePlace("?view=library");
    expect(isRefinement(library, parsePlace("?view=library&q=a"))).toBe(true);
    expect(isRefinement(library, parsePlace("?view=runs"))).toBe(false);
    expect(isRefinement(parsePlace("?article=1"), parsePlace("?article=2"))).toBe(false);
  });
});
