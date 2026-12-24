import type { CheckStatus, HealthCheck } from "../../types/health";
import { Badge, type Tone } from "../common/Badge";

const STATUS: Readonly<Record<CheckStatus, { label: string; tone: Tone }>> = {
  ok: { label: "정상", tone: "success" },
  warning: { label: "주의", tone: "warn" },
  error: { label: "오류", tone: "danger" },
  disabled: { label: "설정 안 함", tone: "neutral" },
};

export function HealthRow({ label, check }: { label: string; check: HealthCheck }) {
  const { label: status, tone } = STATUS[check.status];
  const details = [check.version, check.message, check.target].filter(Boolean);
  return (
    <div className="health-row">
      <div className="health-row-head">
        <span>{label}</span>
        <Badge tone={tone}>{status}</Badge>
      </div>
      {details.map((detail) => (
        <div key={detail} className="health-row-detail">{detail}</div>
      ))}
    </div>
  );
}
