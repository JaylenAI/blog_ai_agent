import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { createPortal } from "react-dom";
import { cancelExit, playExit } from "../../services/motion";
import { useDialogStore } from "../../stores/dialog-store";
import { IconButton } from "./Button";
import { Icons } from "./Icons";
import { useLeaving } from "./Presence";

type DialogVariant = "modal" | "sheet" | "drawer-start" | "drawer-end";

interface DialogProps {
  variant?: DialogVariant;
  size?: "sm" | "md" | "lg" | "xl";
  /** 제목 줄(DialogHeader)이 없는 창의 이름. */
  label?: string;
  className?: string;
  /** 닫아도 내용을 남겨 두는 창(서랍)만 넘긴다. */
  open?: boolean;
  onClose: () => void;
  children: ReactNode;
}

interface DialogContextValue {
  titleId: string;
  dialog: RefObject<HTMLDialogElement | null>;
  onClose: () => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

/**
 * 화면 위에 뜨는 모든 창의 틀.
 * 브라우저의 <dialog> 가 겹치는 순서, Esc, 포커스 가두기와 되돌리기를 맡는다.
 * Presence 안에 두면 닫히는 움직임까지 보여 준다.
 */
export function Dialog({
  variant = "modal",
  size = "md",
  label,
  className = "",
  open = true,
  onClose,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const pressedBackdrop = useRef(false);
  const leave = useLeaving();
  const shown = open && leave === null;
  // 연 자리의 스타일에 갇히지 않게 밖에 그린다. 창 안에서 연 창은 그 창에 둔다.
  const outer = useContext(DialogContext);
  const [host] = useState(() => outer?.dialog.current ?? document.body);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !shown) return;
    const { push, remove } = useDialogStore.getState();
    cancelExit(dialog);
    dialog.showModal();
    // 그냥 두면 닫기 버튼에 초점이 간다. 틀에 두어 Tab 한 번으로 첫 항목부터 돌게 한다.
    panelRef.current?.focus();
    push(dialog);
    return () => {
      dialog.close();
      remove(dialog);
    };
  }, [shown]);

  // 닫자마자 뒤 화면을 쓸 수 있다. 여기서는 닫힌 창의 모습만 잠시 더 보여 준다.
  const wasShown = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!shown && wasShown.current && dialog) {
      playExit(dialog, () => {
        delete dialog.dataset.leaving;
        leave?.();
      });
    }
    wasShown.current = shown;
  }, [shown, leave]);

  const isSelf = (e: SyntheticEvent) => e.target === e.currentTarget;

  return createPortal(
    <DialogContext value={{ titleId, dialog: ref, onClose }}>
      <dialog
        ref={ref}
        className={`dialog dialog-${variant} dialog-${size} ${className}`.trim()}
        aria-label={label}
        aria-labelledby={label ? undefined : titleId}
        onCancel={(e) => {
          if (!isSelf(e)) return;
          e.preventDefault();
          onClose();
        }}
        onClose={(e) => {
          // 브라우저가 스스로 닫았을 때만 알린다. 우리가 닫은 것은 이미 알고 있다.
          if (isSelf(e) && shown && !e.currentTarget.open) onClose();
        }}
        onPointerDown={(e: PointerEvent) => {
          pressedBackdrop.current = isSelf(e);
        }}
        onClick={(e: MouseEvent) => {
          // 안에서 글자를 고르다 바깥에서 손을 떼도 닫히지 않게, 누른 자리까지 본다.
          if (isSelf(e) && pressedBackdrop.current) onClose();
        }}
      >
        <div ref={panelRef} className="dialog-panel" tabIndex={-1}>
          {children}
        </div>
      </dialog>
    </DialogContext>,
    host,
  );
}

interface DialogHeaderProps {
  /** 제목 앞에 붙는 표시. */
  lead?: ReactNode;
  /** 제목 뒤에 흐리게 붙는 설명. */
  note?: ReactNode;
  children: ReactNode;
}

export function DialogHeader({ lead, note, children }: DialogHeaderProps) {
  const titleId = useContext(DialogContext)?.titleId;
  return (
    <header className="dialog-head">
      {lead}
      <h2 className="dialog-title" id={titleId}>
        {children}
      </h2>
      {note && <span className="dialog-note">{note}</span>}
      <DialogClose />
    </header>
  );
}

/** 닫기 버튼. 창 밖(본문 옆에 붙은 칸)에서는 보이지 않는다. */
export function DialogClose() {
  const dialog = useContext(DialogContext);
  if (!dialog) return null;
  return (
    <IconButton label="닫기" className="dialog-close" onClick={dialog.onClose}>
      <Icons.X />
    </IconButton>
  );
}
