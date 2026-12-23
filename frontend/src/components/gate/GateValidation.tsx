import { loadValidations } from "../../services/pipeline/validations";
import { useValidation } from "../../stores/pipeline-store";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { RewriteNote } from "../validation/RewriteNote";
import { ValidationRow } from "../validation/ValidationRow";
import { ValidationStats } from "../validation/ValidationStats";

/** 최종 검수에서 사람이 먼저 볼 것 — 통과하지 못한 항목과 그 이유. */
export function GateValidation({ articleId }: { articleId: number }) {
  const state = useValidation(articleId);

  if (state?.status === "failed") {
    return (
      <ErrorState
        message={`검증 결과를 읽지 못했습니다: ${state.error}`}
        onRetry={() => void loadValidations(articleId)}
      />
    );
  }
  if (!state?.report) {
    return state?.status === "ready" ? (
      <div className="empty">아직 검증하지 않은 글입니다</div>
    ) : (
      <LoadingSpinner message="검증 결과를 불러오는 중..." />
    );
  }

  const failed = state.report.validations.filter((v) => !v.passed);
  return (
    <section className="vl-section" aria-label="검증 결과">
      <ValidationStats summary={state.report.summary} />
      <RewriteNote rewrite={state.report.rewrite} />
      {failed.length > 0 && (
        <div className="vl-section-title">
          확인이 필요한 항목 <span className="pill">{failed.length}건</span>
        </div>
      )}
      {failed.map((v, i) => (
        <ValidationRow key={`${v.item}-${i}`} item={v} />
      ))}
    </section>
  );
}
