import type { ValidationSummary } from "../../types/pipeline";
import { Gauge } from "../common/Gauge";

interface ValidationScoreProps {
  summary: ValidationSummary;
  /** 보는 동안 나온 점수인지. */
  just: boolean;
}

/** 통과율과 통과한 수. */
export function ValidationScore({ summary: { score, passed, failed }, just }: ValidationScoreProps) {
  return (
    <div className="vl-score">
      <Gauge value={score} tone={failed === 0 ? "success" : "accent"} just={just}>
        {Math.round(score * 100)}%
      </Gauge>
      <div>
        <div className="vl-score-title">
          {failed === 0 ? "모두 통과했습니다" : `확인할 것이 ${failed}개 있습니다`}
        </div>
        <div className="vl-score-note">
          {passed + failed}개 가운데 {passed}개 통과
        </div>
      </div>
    </div>
  );
}
