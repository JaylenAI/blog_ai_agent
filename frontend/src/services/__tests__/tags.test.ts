import { describe, expect, it } from "vitest";
import { parseTags } from "../tags";

describe("parseTags", () => {
  it("쉼표로 나누고 앞의 # 과 빈 칸, 겹치는 것을 걷어 낸다", () => {
    expect(parseTags(" #캐시, Redis ,, # SSE,캐시")).toEqual(["캐시", "Redis", "SSE"]);
    expect(parseTags(" , # ")).toEqual([]);
  });
});
