import type { ReactNode } from "react";
import type { Tone } from "./Badge";

interface StatProps {
  label: string;
  value: ReactNode;
  tone?: Tone;
}

/** 이름과 숫자 한 쌍. StatGrid 안에 둔다. */
export function Stat({ label, value, tone = "neutral" }: StatProps) {
  return (
    <div className="stat" data-tone={tone}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

export function StatGrid({ compact = false, children }: { compact?: boolean; children: ReactNode }) {
  return (
    <div className="stat-grid" data-compact={compact || undefined}>
      {children}
    </div>
  );
}
