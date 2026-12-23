import type { KeyboardEvent, ReactNode } from "react";
import { Icons } from "../../common/Icons";

interface SbRowProps {
  indent?: number;
  icon?: ReactNode;
  label: ReactNode;
  count?: number;
  dot?: boolean;
  active?: boolean;
  /** 접었다 펴는 줄이면 펼친 상태인지. */
  expanded?: boolean;
  onClick?: () => void;
}

export function SbRow({ indent = 0, icon, label, count, dot, active, expanded, onClick }: SbRowProps) {
  const interactive = onClick && {
    tabIndex: 0,
    role: "button",
    onClick,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
      }
    },
  };

  return (
    <div
      className={`sb-row indent-${indent} ${active ? "active" : ""}`}
      aria-expanded={onClick ? expanded : undefined}
      aria-current={active ? "true" : undefined}
      {...interactive}
    >
      {expanded !== undefined && (
        <Icons.Chevron s={12} w={1.6} className={`chev ${expanded ? "open" : ""}`} />
      )}
      {icon && <span className="ico">{icon}</span>}
      {dot && <span className="dot" />}
      <span className="lbl">{label}</span>
      {count !== undefined && <span className="count">{count.toLocaleString()}</span>}
    </div>
  );
}
