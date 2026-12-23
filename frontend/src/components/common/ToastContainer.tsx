import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TOAST } from "../../constants/ui";
import { useDialogStore } from "../../stores/dialog-store";
import { useToastStore, type Toast } from "../../stores/toast-store";
import { Icons } from "./Icons";

const ICONS: Record<Toast["type"], ReactNode> = {
  success: <Icons.Check s={14} w={2} />,
  error: <Icons.X s={14} w={2} />,
  info: <Icons.Info s={14} />,
};

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const removeToast = useToastStore((s) => s.removeToast);
  // 창이 떠 있으면 그 밖은 누를 수 없다. 알림을 맨 위 창 안에 그려 가려지지 않게 한다.
  const topDialog = useDialogStore((s) => s.stack[s.stack.length - 1]);

  useEffect(() => {
    if (toasts.length === 0) return;

    const timers = toasts.map((toast) =>
      setTimeout(() => removeToast(toast.id), TOAST.AUTO_DISMISS_MS),
    );
    return () => timers.forEach(clearTimeout);
  }, [toasts, removeToast]);

  if (toasts.length === 0) return null;

  return createPortal(
    <div className="toasts" role="region" aria-label="알림">
      {toasts.map((toast) => (
        <div key={toast.id} role={toast.type === "error" ? "alert" : "status"} className={`toast ${toast.type}`}>
          <span className="toast-icon">{ICONS[toast.type]}</span>
          <span className="toast-message">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="알림 닫기"
            onClick={() => removeToast(toast.id)}
          >
            <Icons.X s={12} />
          </button>
        </div>
      ))}
    </div>,
    topDialog ?? document.body,
  );
}
