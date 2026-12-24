import { create } from "zustand";
import { TOAST } from "../constants/ui";

export interface Toast {
  id: number;
  type: "error" | "success" | "info";
  message: string;
}

interface ToastState {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, "id">) => void;
  removeToast: (id: number) => void;
}

let lastId = 0;

/** 같은 말은 한 번만 두고, 넘치면 실패가 아닌 것부터 거둔다. */
function stack(shown: Toast[], next: Toast): Toast[] {
  const toasts = shown.filter((t) => t.type !== next.type || t.message !== next.message);
  while (toasts.length >= TOAST.MAX) {
    const minor = toasts.findIndex((t) => t.type !== "error");
    toasts.splice(Math.max(minor, 0), 1);
  }
  return [...toasts, next];
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  addToast: (toast) => set((s) => ({ toasts: stack(s.toasts, { ...toast, id: ++lastId }) })),
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
