import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState, type ChangeEvent } from "react";
import { DEBOUNCE } from "../../constants/ui";
import { useSearchText } from "../use-search-text";

function setup() {
  const { result } = renderHook(() => {
    const [term, setTerm] = useState("");
    return { term, setTerm, ...useSearchText(term, setTerm) };
  });
  const type = (value: string) =>
    act(() =>
      result.current.inputProps.onChange({ target: { value } } as ChangeEvent<HTMLInputElement>),
    );
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  return { result, type, wait };
}

describe("useSearchText", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("입력이 멈춘 뒤 한 번만 검색어를 바꾼다", () => {
    const { result, type, wait } = setup();
    type("re");
    wait(DEBOUNCE.SEARCH_MS - 1);
    type("react ");
    wait(DEBOUNCE.SEARCH_MS - 1);
    expect(result.current.term).toBe("");
    wait(1);
    expect(result.current.term).toBe("react");
  });

  it("한글을 조합하는 동안에는 더 기다리고, 덜 쓴 글자로는 찾지 않는다", () => {
    const { result, type, wait } = setup();
    act(() => result.current.inputProps.onCompositionStart());
    type("도ㅋ");
    wait(DEBOUNCE.SEARCH_COMPOSING_MS * 2);
    expect(result.current.term).toBe("");

    type("도커");
    wait(DEBOUNCE.SEARCH_MS);
    expect(result.current.term).toBe("");
    wait(DEBOUNCE.SEARCH_COMPOSING_MS - DEBOUNCE.SEARCH_MS);
    expect(result.current.term).toBe("도커");
  });

  it("지우면 기다리지 않고 비운다", () => {
    const { result, type, wait } = setup();
    type("react");
    wait(DEBOUNCE.SEARCH_MS);
    act(() => result.current.clear());
    expect(result.current.term).toBe("");
    expect(result.current.inputProps.value).toBe("");
  });

  it("밖에서 검색어를 바꾸면 칸도 따라간다", () => {
    const { result } = setup();
    act(() => result.current.setTerm("도커"));
    expect(result.current.inputProps.value).toBe("도커");
  });
});
