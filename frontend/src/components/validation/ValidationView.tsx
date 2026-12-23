import type { ReactNode } from "react";
import { useJustDone } from "../../hooks/use-just-done";
import { isBusy } from "../../services/pipeline/run-state";
import { loadValidations } from "../../services/pipeline/validations";
import { useActiveRun, useValidation } from "../../stores/pipeline-store";
import type { ValidationReport } from "../../types/pipeline";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { RewriteProgressLine } from "./RewriteProgressLine";

interface ValidationViewProps {
  articleId: number;
  /** just 는 보는 동안 나온 결과인지. */
  children: (report: ValidationReport, just: boolean) => ReactNode;
}

/** 검증하는 중, 읽는 중, 읽지 못함, 검증 전을 구분하고 결과가 있을 때만 내용을 그린다. */
export function ValidationView({ articleId, children }: ValidationViewProps) {
  const state = useValidation(articleId);
  const run = useActiveRun();
  const validating = isBusy(run) && run.stage === "validator";
  const just = useJustDone(!validating);

  if (validating) {
    return (
      <div className="vl-note" role="status">
        {run.rewrite ? <RewriteProgressLine rewrite={run.rewrite} /> : "본문을 검증하는 중입니다"}
      </div>
    );
  }
  const report = state?.report ?? null;
  return (
    <>
      {state?.status === "failed" && (
        <ErrorState
          message={`검증 결과를 읽지 못했습니다: ${state.error}`}
          onRetry={() => void loadValidations(articleId)}
        />
      )}
      {state?.status === "ready" && !report && <EmptyState>아직 검증하지 않은 글입니다</EmptyState>}
      {state?.status !== "ready" && state?.status !== "failed" && !report && (
        <LoadingSpinner message="검증 결과를 불러오는 중..." />
      )}
      {report && children(report, just)}
    </>
  );
}
