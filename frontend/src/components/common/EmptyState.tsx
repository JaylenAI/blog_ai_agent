import type { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  description?: string;
  /** 무엇이 없는지. */
  children: ReactNode;
}

/** 보여 줄 것이 정말로 없을 때. 읽지 못한 것은 ErrorState 로 말한다. */
export function EmptyState({ icon, description, children }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon}
      <p className="empty-title">{children}</p>
      {description && <p className="empty-desc">{description}</p>}
    </div>
  );
}
