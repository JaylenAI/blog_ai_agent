import { loadValidations } from "../../services/pipeline/validations";
import { useValidation } from "../../stores/pipeline-store";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { RewriteNote } from "../validation/RewriteNote";
import { ValidationRow } from "../validation/ValidationRow";
import { ValidationStats } from "../validation/ValidationStats";

interface GateValidationProps {
  articleId: number;
  /** 통과한 항목을 볼지, 사람이 확인해야 할 항목을 볼지. */
  passed: boolean;
}

export function GateValidation({ articleId, passed }: GateValidationProps) {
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
      <EmptyState>아직 검증하지 않은 글입니다</EmptyState>
    ) : (
      <LoadingSpinner message="검증 결과를 불러오는 중..." />
    );
  }

  const items = state.report.validations.filter((v) => v.passed === passed);
  return (
    <section aria-label={passed ? "통과한 항목" : "확인이 필요한 항목"}>
      {!passed && (
        <>
          <ValidationStats summary={state.report.summary} />
          <RewriteNote rewrite={state.report.rewrite} />
        </>
      )}
      {items.length === 0 && (
        <EmptyState>
          {passed ? "통과한 항목이 없습니다" : "확인이 필요한 항목이 없습니다"}
        </EmptyState>
      )}
      {items.map((v, i) => (
        <ValidationRow key={`${v.item}-${i}`} item={v} />
      ))}
    </section>
  );
}
