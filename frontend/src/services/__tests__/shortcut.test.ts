import { describe, expect, it } from "vitest";
import { isShortcut } from "../shortcut";

const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

describe("isShortcut", () => {
  it("Ctrl 이나 ⌘ 와 함께 누른 글쇠만 받는다", () => {
    expect(isShortcut(press({ key: "k", ctrlKey: true }), "k")).toBe(true);
    expect(isShortcut(press({ key: "K", metaKey: true }), "k")).toBe(true);
    expect(isShortcut(press({ key: "k" }), "k")).toBe(false);
    expect(isShortcut(press({ key: "K", ctrlKey: true, shiftKey: true }), "k")).toBe(false);
  });

  it("한글 자판이면 글쇠의 자리로 본다", () => {
    expect(isShortcut(press({ key: "ㅏ", code: "KeyK", ctrlKey: true }), "k")).toBe(true);
    expect(isShortcut(press({ key: "t", code: "KeyK", ctrlKey: true }), "k")).toBe(false);
  });
});
