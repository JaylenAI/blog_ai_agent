import type { ReactNode } from "react";

interface GaugeProps {
  /** 0 에서 1 까지. */
  value: number;
  tone?: "accent" | "success";
  size?: "md" | "sm";
  /** 보는 동안 나온 값이면 빈 고리에서부터 찬다. */
  just?: boolean;
  /** 고리 안에 적는 것. */
  children?: ReactNode;
}

/** 얼마나 찼는지 보여 주는 고리. 화면 읽기 프로그램에는 옆에 적은 말이 읽힌다. */
export function Gauge({ value, tone = "accent", size = "md", just = false, children }: GaugeProps) {
  return (
    <span
      className="gauge"
      data-tone={tone}
      data-size={size}
      data-just={just || undefined}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="gauge-track" cx="18" cy="18" r="16" />
        <circle
          className="gauge-fill"
          cx="18"
          cy="18"
          r="16"
          pathLength={1}
          style={{ strokeDashoffset: 1 - value }}
        />
      </svg>
      {children !== undefined && <span className="gauge-value">{children}</span>}
    </span>
  );
}
