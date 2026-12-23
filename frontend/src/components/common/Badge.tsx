import type { ReactNode } from "react";

export type Tone = "neutral" | "accent" | "success" | "warn" | "danger";

/** 짧은 표시 하나 — 상태, 종류, 개수. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="badge" data-tone={tone}>
      {children}
    </span>
  );
}
