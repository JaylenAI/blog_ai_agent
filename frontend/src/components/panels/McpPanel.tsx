import { api } from "../../api/client";
import { useLoaded } from "../../hooks/use-loaded";
import type { CheckName } from "../../types/health";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { HealthRow } from "./HealthRow";

const CHECKS: readonly { name: CheckName; label: string }[] = [
  { name: "claude_cli", label: "Claude CLI" },
  { name: "mermaid_cli", label: "Mermaid CLI" },
  { name: "database", label: "DB" },
  { name: "obsidian_vault", label: "Obsidian 폴더" },
];

export function McpPanel() {
  const { data, loading, failure, reload } = useLoaded(api.health.detailed, 0);

  if (failure) return <ErrorState message={`시스템 상태를 읽지 못했습니다. ${failure}`} onRetry={reload} />;
  if (!data) return <LoadingSpinner message="시스템 상태 확인 중..." />;

  return (
    <div className="sb-panel-info">
      {CHECKS.map(({ name, label }) => (
        <HealthRow key={name} label={label} check={data.checks[name]} />
      ))}
      <button className="btn subtle health-retry" onClick={reload} disabled={loading}>
        {loading ? "확인 중..." : "다시 확인"}
      </button>
    </div>
  );
}
