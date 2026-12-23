import type { CheckStatus, HealthCheck } from "../../types/health";

const STATUS_LABELS: Record<CheckStatus, string> = {
  ok: "정상",
  warning: "주의",
  error: "오류",
  disabled: "설정 안 함",
};

export function HealthRow({ label, check }: { label: string; check: HealthCheck }) {
  const details = [check.version, check.message, check.target].filter(Boolean);
  return (
    <div className="health-row">
      <div className="health-row-head">
        <span>{label}</span>
        <span className={`sp-status-badge ${check.status}`}>{STATUS_LABELS[check.status]}</span>
      </div>
      {details.map((detail) => (
        <div key={detail} className="health-row-detail">{detail}</div>
      ))}
    </div>
  );
}
