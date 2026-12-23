import type { ValidationSummary } from "../../types/pipeline";

interface ValidationStatsProps {
  summary: ValidationSummary;
  compact?: boolean;
}

export function ValidationStats({ summary, compact = false }: ValidationStatsProps) {
  const stats = [
    { label: "통과", value: summary.passed, tone: "pass" },
    { label: "확인 필요", value: summary.failed, tone: "warn" },
    { label: "통과율", value: `${Math.round(summary.score * 100)}%`, tone: "" },
  ];
  return (
    <div className={`validate-grid ${compact ? "compact" : ""}`.trim()}>
      {stats.map((s) => (
        <div key={s.label} className={`vstat ${s.tone}`.trim()}>
          <div className="label">{s.label}</div>
          <div className="value">{s.value}</div>
        </div>
      ))}
    </div>
  );
}
