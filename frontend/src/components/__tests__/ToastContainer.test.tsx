import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog } from "../common/Dialog";
import { ToastContainer } from "../common/ToastContainer";
import { TOAST } from "../../constants/ui";
import { useToastStore } from "../../stores/toast-store";

describe("ToastContainer", () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it("renders nothing when no toasts", () => {
    render(<ToastContainer />);
    expect(screen.queryByRole("region", { name: "알림" })).toBeNull();
  });

  it("renders toast messages", () => {
    useToastStore.getState().addToast({
      type: "success",
      message: "저장했습니다",
    });

    render(<ToastContainer />);
    expect(screen.getByRole("status")).toHaveTextContent("저장했습니다");
  });

  it("renders multiple toasts", () => {
    useToastStore.getState().addToast({
      type: "success",
      message: "첫번째",
    });
    useToastStore.getState().addToast({
      type: "error",
      message: "두번째",
    });

    render(<ToastContainer />);
    expect(screen.getByText("첫번째")).toBeTruthy();
    expect(screen.getByText("두번째")).toBeTruthy();
  });

  it("같은 말은 한 번만, 셋까지만 두고 실패를 먼저 거두지 않는다", () => {
    const { addToast } = useToastStore.getState();
    addToast({ type: "error", message: "실패" });
    for (const message of ["하나", "둘", "셋", "셋"]) addToast({ type: "success", message });
    render(<ToastContainer />);
    const shown = useToastStore.getState().toasts.map((t) => t.message);
    expect(shown).toEqual(["실패", "둘", "셋"]);
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("removes toast on close button click", async () => {
    useToastStore.getState().addToast({
      type: "info",
      message: "닫기 테스트",
    });

    render(<ToastContainer />);
    expect(screen.getByText("닫기 테스트")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "알림 닫기" }));

    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("창이 떠 있으면 그 안에 그려 가려지지 않는다", () => {
    render(
      <>
        <Dialog label="창" onClose={() => {}}>
          내용
        </Dialog>
        <ToastContainer />
      </>,
    );
    act(() => useToastStore.getState().addToast({ type: "error", message: "복사 실패" }));
    expect(screen.getByRole("dialog")).toContainElement(screen.getByRole("alert"));
  });

  it("auto-dismisses after timeout", () => {
    vi.useFakeTimers();

    useToastStore.getState().addToast({
      type: "success",
      message: "자동 사라짐",
    });

    render(<ToastContainer />);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(5000);
    expect(useToastStore.getState().toasts).toHaveLength(0);

    vi.useRealTimers();
  });

  it("올려 둔 채로 창이 닫혀도 알림은 때가 되면 사라진다", () => {
    vi.useFakeTimers();
    const dialog = (
      <Dialog label="창" onClose={() => {}}>
        내용
      </Dialog>
    );
    const { rerender } = render(<>{dialog}<ToastContainer /></>);
    act(() => useToastStore.getState().addToast({ type: "error", message: "실패" }));
    fireEvent.pointerEnter(screen.getByRole("region", { name: "알림" }));

    rerender(<>{null}<ToastContainer /></>);
    act(() => vi.advanceTimersByTime(TOAST.AUTO_DISMISS_MS));
    expect(useToastStore.getState().toasts).toHaveLength(0);

    vi.useRealTimers();
  });
});
