import type { ReactNode } from "react";
import { useHealth } from "../../hooks/use-health";
import type { HealthReport } from "../../types/health";
import { LoadedView } from "../common/LoadedView";

interface HealthPanelProps {
  /** 「시스템 상태를」 처럼 조사까지 붙인 이름. */
  what: string;
  note?: ReactNode;
  children: (checks: HealthReport["checks"]) => ReactNode;
}

/** 상태 점검 결과와 다시 확인하는 단추. */
export function HealthPanel({ what, note, children }: HealthPanelProps) {
  const health = useHealth();
  return (
    <LoadedView loaded={health} what={what}>
      {({ checks }) => (
        <div className="sb-panel-info">
          {children(checks)}
          <button
            type="button"
            className="btn subtle health-retry"
            onClick={health.reload}
            disabled={health.loading}
          >
            {health.loading ? "확인 중..." : "다시 확인"}
          </button>
          {note}
        </div>
      )}
    </LoadedView>
  );
}
