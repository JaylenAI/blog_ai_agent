import type { ValidationSummary } from "../../types/pipeline";
import { Stat, StatGrid } from "../common/Stat";

interface ValidationStatsProps {
  summary: ValidationSummary;
  compact?: boolean;
}

export function ValidationStats({ summary, compact }: ValidationStatsProps) {
  return (
    <StatGrid compact={compact}>
      <Stat label="통과" value={summary.passed} tone="success" />
      <Stat label="확인 필요" value={summary.failed} tone="warn" />
      <Stat label="통과율" value={`${Math.round(summary.score * 100)}%`} />
    </StatGrid>
  );
}
