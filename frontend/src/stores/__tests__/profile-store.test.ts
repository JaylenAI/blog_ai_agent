import { describe, expect, it } from "vitest";
import { initialsOf } from "../profile-store";

const profile = (author: string, avatar_initials = "") => ({
  author,
  avatar_initials,
  blog_name: "",
  blog_url: "",
});

describe("initialsOf", () => {
  it.each([
    ["Kim Minsu", "KM"],
    ["Jaylen H.", "JH"],
    ["김민수", "김민"],
    ["writer", "WR"],
    ["", ""],
  ])("%s → %s", (author, expected) => {
    expect(initialsOf(profile(author))).toBe(expected);
  });

  it("직접 정한 이니셜이 있으면 그것을 쓴다", () => {
    expect(initialsOf(profile("Kim Minsu", "MS"))).toBe("MS");
  });
});
