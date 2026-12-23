import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TOAST } from "../../constants/ui";
import { classNames } from "../../services/class-names";
import { playExit } from "../../services/motion";
import { useDialogStore } from "../../stores/dialog-store";
import { useToastStore, type Toast } from "../../stores/toast-store";
import { IconButton } from "./Button";
import { Icons } from "./Icons";

const ICONS: Record<Toast["type"], ReactNode> = {
  success: <Icons.Check s={14} w={2} />,
  error: <Icons.X s={14} w={2} />,
  info: <Icons.Info s={14} />,
};

/** 화면 아래에 붙어 있는 줄. 알림은 그 위에 떠서 단추를 가리지 않는다. */
const BOTTOM_BARS = ".dialog-foot, .list-foot, .pk-publication";

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  // 창이 떠 있으면 그 밖은 누를 수 없다. 알림을 맨 위 창 안에 그려 가려지지 않게 한다.
  const topDialog = useDialogStore((s) => s.stack[s.stack.length - 1]);
  const region = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState(false);

  useLayoutEffect(() => {
    const bar = (topDialog ?? document).querySelector(BOTTOM_BARS)?.getBoundingClientRect();
    const covered = bar?.height ? window.innerHeight - bar.top : 0;
    region.current?.style.setProperty("--covered", `${Math.max(0, covered)}px`);
  }, [toasts, topDialog]);

  if (toasts.length === 0) return null;

  return createPortal(
    <div
      ref={region}
      className="toasts"
      role="region"
      aria-label="알림"
      onPointerEnter={() => setReading(true)}
      onPointerLeave={() => setReading(false)}
      onFocus={() => setReading(true)}
      onBlur={() => setReading(false)}
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} paused={reading} />
      ))}
    </div>,
    topDialog ?? document.body,
  );
}

/** 읽는 동안(올려 두거나 초점이 있는 동안)에는 사라지지 않는다. */
function ToastItem({ toast, paused }: { toast: Toast; paused: boolean }) {
  const { id, type, message } = toast;
  const item = useRef<HTMLDivElement>(null);
  const removeToast = useToastStore((s) => s.removeToast);

  const leave = useCallback(() => {
    if (item.current) playExit(item.current, () => removeToast(id));
  }, [id, removeToast]);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(leave, TOAST.AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [paused, leave]);

  return (
    <div ref={item} role={type === "error" ? "alert" : "status"} className={classNames("toast", type)}>
      <span className="toast-icon">{ICONS[type]}</span>
      <span className="toast-message">{message}</span>
      <IconButton size="xs" label="알림 닫기" onClick={leave}>
        <Icons.X s={12} />
      </IconButton>
    </div>
  );
}
