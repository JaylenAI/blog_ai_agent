import { create } from "zustand";

interface DialogState {
  /** 떠 있는 창. 뒤에 있을수록 위에 보인다. */
  stack: readonly HTMLDialogElement[];
  push: (dialog: HTMLDialogElement) => void;
  remove: (dialog: HTMLDialogElement) => void;
}

export const useDialogStore = create<DialogState>((set) => ({
  stack: [],
  push: (dialog) => set((s) => ({ stack: [...s.stack.filter((d) => d !== dialog), dialog] })),
  remove: (dialog) => set((s) => ({ stack: s.stack.filter((d) => d !== dialog) })),
}));

/** 창이 떠 있으면 Esc 는 그 창의 것이다. 뒤쪽 화면의 단축키는 쉰다. */
export function isDialogOpen(): boolean {
  return useDialogStore.getState().stack.length > 0;
}
