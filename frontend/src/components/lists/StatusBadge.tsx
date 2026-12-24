import type { StatusDisplay } from "../../constants/status";
import { useChanged } from "../../hooks/use-changed";

/** 보는 동안 상태가 바뀌면 새 상태가 나타나는 것이 보인다. */
export function StatusBadge({ label, tone }: StatusDisplay) {
  const changed = useChanged(label);
  return (
    <span key={label} className="status-badge" data-tone={tone} data-changed={changed || undefined}>
      {label}
    </span>
  );
}
