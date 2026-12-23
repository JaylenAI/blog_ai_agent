import { Dialog, DialogHeader } from "./Dialog";

interface Props {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = "확인",
  cancelLabel = "취소",
  variant = "primary",
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Dialog size="sm" onClose={onCancel}>
      <DialogHeader>{title}</DialogHeader>
      <div className="dialog-body">{message}</div>
      <div className="dialog-foot">
        <button type="button" className="btn subtle" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className={`btn ${variant}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
