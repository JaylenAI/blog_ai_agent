import type { StatusDisplay } from "../../constants/status";

export function StatusBadge({ label, tone }: StatusDisplay) {
  return (
    <span className="status-badge" data-tone={tone}>
      {label}
    </span>
  );
}
