import { describe, it, expect, beforeEach } from "vitest";
import { useToastStore } from "../toast-store";
import { act } from "@testing-library/react";

beforeEach(() => {
  act(() => useToastStore.setState({ toasts: [] }));
});

describe("useToastStore", () => {
  it("starts with empty toasts", () => {
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it("addToast appends a toast with generated id", () => {
    act(() =>
      useToastStore.getState().addToast({
        type: "success",
        message: "완료!",
      }),
    );
    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ type: "success", message: "완료!" });
    expect(toasts[0]?.id).toBeTruthy();
  });

  it("addToast appends multiple toasts in order", () => {
    act(() => {
      useToastStore.getState().addToast({ type: "error", message: "에러 1" });
      useToastStore.getState().addToast({ type: "info", message: "정보 1" });
      useToastStore.getState().addToast({ type: "success", message: "성공 1" });
    });
    const toasts = useToastStore.getState().toasts;
    expect(toasts.map((toast) => toast.type)).toEqual(["error", "info", "success"]);
  });

  it("removeToast removes by id", () => {
    act(() => {
      useToastStore.getState().addToast({ type: "error", message: "삭제 대상" });
      useToastStore.getState().addToast({ type: "info", message: "유지" });
    });
    const [target] = useToastStore.getState().toasts;
    act(() => useToastStore.getState().removeToast(target!.id));
    const remaining = useToastStore.getState().toasts;
    expect(remaining.map((toast) => toast.message)).toEqual(["유지"]);
  });

  it("removeToast with unknown id does nothing", () => {
    act(() =>
      useToastStore.getState().addToast({ type: "info", message: "test" }),
    );
    act(() => useToastStore.getState().removeToast(-1));
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it("each toast gets unique id", () => {
    act(() => {
      useToastStore.getState().addToast({ type: "info", message: "a" });
      useToastStore.getState().addToast({ type: "info", message: "b" });
    });
    const ids = useToastStore.getState().toasts.map((toast) => toast.id);
    expect(new Set(ids).size).toBe(2);
  });
});
