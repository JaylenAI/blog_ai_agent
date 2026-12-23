import type { ReactNode } from "react";
import type { PanelSide } from "../../constants/layout";
import { isDocked, isPanelOpen, useUIStore } from "../../stores/ui-store";
import { Dialog } from "../common/Dialog";

interface SidePanelProps {
  side: PanelSide;
  label: string;
  className: string;
  children: ReactNode;
}

/** 본문 옆 칸. 넓으면 본문 옆에 붙고, 좁으면 버튼을 눌러 여는 서랍이 된다. */
export function SidePanel({ side, label, className, children }: SidePanelProps) {
  const docked = useUIStore((s) => isDocked(s, side));
  const open = useUIStore((s) => isPanelOpen(s, side));
  const closeDrawer = useUIStore((s) => s.closeDrawer);

  if (docked) {
    return (
      <aside className={`side-panel ${className}`} aria-label={label} hidden={!open}>
        {children}
      </aside>
    );
  }
  return (
    <Dialog
      variant={side === "sidebar" ? "drawer-start" : "drawer-end"}
      label={label}
      open={open}
      onClose={closeDrawer}
    >
      <aside className={`side-panel ${className}`}>{children}</aside>
    </Dialog>
  );
}
