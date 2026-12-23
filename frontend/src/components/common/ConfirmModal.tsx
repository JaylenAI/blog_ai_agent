import { Button } from "./Button";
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
        <Button onClick={onCancel}>{cancelLabel}</Button>
        <Button tone="primary" mood={variant === "danger" ? "danger" : undefined} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
