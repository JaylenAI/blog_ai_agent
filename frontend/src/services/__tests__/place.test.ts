import { describe, expect, it } from "vitest";
import { formatPlace, parsePlace } from "../place";

describe("place", () => {
  it.each(["", "?article=12", "?panel=settings", "?article=12&panel=style-guide"])(
    "%s 는 읽고 다시 적어도 같다",
    (search) => expect(formatPlace(parsePlace(search))).toBe(search),
  );

  it.each(["?article=abc", "?article=-1", "?article=1.5", "?panel=toString", "?other=1"])(
    "%s 처럼 모르는 값은 버린다",
    (search) => expect(formatPlace(parsePlace(search))).toBe(""),
  );
});
