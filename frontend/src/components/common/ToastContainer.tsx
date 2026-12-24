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

/** 알림이 뜬 자리의 아래 줄. 닫히는 중인 창은 아직 문서에 있어도 세지 않는다. */
function bottomBar(topDialog: Element | undefined): HTMLElement | undefined {
  const bars = (topDialog ?? document).querySelectorAll<HTMLElement>(BOTTOM_BARS);
  return Array.from(bars).find((bar) => topDialog !== undefined || !bar.closest("dialog"));
}

/** 다 움직이고 나면 놓일 자리. 창이 올라오는 동안에는 보이는 위치와 다르다. */
function restingTop(element: HTMLElement): number {
  let top = 0;
  let at: HTMLElement | null = element;
  while (at) {
    const parent = at.offsetParent as HTMLElement | null;
    top += at.offsetTop - (parent?.scrollTop ?? 0);
    at = parent;
  }
  return top;
}

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  // 창이 떠 있으면 그 밖은 누를 수 없다. 알림을 맨 위 창 안에 그려 가려지지 않게 한다.
  const topDialog = useDialogStore((s) => s.stack[s.stack.length - 1]);

  if (toasts.length === 0) return null;
  return createPortal(
    <ToastRegion toasts={toasts} topDialog={topDialog} />,
    topDialog ?? document.body,
  );
}

/**
 * 알림이 놓이는 자리. 그리는 곳이 바뀌면 통째로 새로 만들어진다.
 * 올려 둔 채로 창이 닫히면 벗어났다는 신호가 오지 않으므로, 읽는 중이라는 상태도 여기에 둔다.
 */
function ToastRegion({ toasts, topDialog }: { toasts: Toast[]; topDialog: Element | undefined }) {
  const region = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState(false);

  useLayoutEffect(() => {
    const bar = bottomBar(topDialog);
    const covered = bar?.offsetHeight ? window.innerHeight - restingTop(bar) : 0;
    region.current?.style.setProperty("--covered", `${Math.max(0, covered)}px`);
  }, [toasts, topDialog]);

  return (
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
    </div>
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
