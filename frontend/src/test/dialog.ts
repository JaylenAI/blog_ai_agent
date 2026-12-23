import { fireEvent } from "@testing-library/react";

/** 브라우저는 Esc 를 받으면 맨 위 창에 cancel 을 보낸다. */
export function pressEscape(dialog: HTMLElement): void {
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
}

export function clickBackdrop(dialog: HTMLElement): void {
  fireEvent.pointerDown(dialog);
  fireEvent.click(dialog);
}
