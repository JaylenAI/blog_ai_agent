import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isDialogOpen } from "../../stores/dialog-store";
import { clickBackdrop, pressEscape } from "../../test/dialog";
import { ConfirmModal } from "../common/ConfirmModal";

const onConfirm = vi.fn();
const onCancel = vi.fn();

function open(props: Partial<Parameters<typeof ConfirmModal>[0]> = {}) {
  return render(
    <ConfirmModal
      title="삭제 확인"
      message="정말 삭제하시겠습니까?"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
}

describe("ConfirmModal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("제목이 창의 이름이고 내용이 보인다", () => {
    open();
    expect(screen.getByRole("dialog", { name: "삭제 확인" })).toHaveTextContent(
      "정말 삭제하시겠습니까?",
    );
  });

  it("버튼 이름을 바꿀 수 있고, 위험한 일은 따로 표시한다", () => {
    open({ confirmLabel: "버리기", cancelLabel: "계속 편집", variant: "danger" });
    expect(screen.getByRole("button", { name: "버리기" })).toHaveClass("danger");
    expect(screen.getByRole("button", { name: "계속 편집" })).toBeInTheDocument();
  });

  it("확인과 취소를 알린다", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("Esc, 닫기 버튼, 바깥 누르기는 모두 취소다", () => {
    open();
    pressEscape(screen.getByRole("dialog"));
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    clickBackdrop(screen.getByRole("dialog"));
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it("안에서 누르기 시작해 바깥에서 떼면 닫히지 않는다", () => {
    open();
    fireEvent.pointerDown(screen.getByText("정말 삭제하시겠습니까?"));
    fireEvent.click(screen.getByRole("dialog"));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("떠 있는 동안만 창이 열린 것으로 센다", () => {
    const { unmount } = open();
    expect(isDialogOpen()).toBe(true);
    unmount();
    expect(isDialogOpen()).toBe(false);
  });
});
