import { VALIDATION_CATEGORIES } from "../../constants/validation-categories";
import { loadValidations } from "../../services/pipeline/validations";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun, useValidation } from "../../stores/pipeline-store";
import { isBusy } from "../../services/pipeline/run-state";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { RewriteNote } from "../validation/RewriteNote";
import { RewriteProgressLine } from "../validation/RewriteProgressLine";
import { ValidationRow } from "../validation/ValidationRow";
import { ValidationStats } from "../validation/ValidationStats";

export function ValidationTab() {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const state = useValidation(articleId);
  const run = useActiveRun();

  if (articleId === undefined) {
    return <div className="empty">글을 열면 검증 결과가 보입니다</div>;
  }
  if (isBusy(run) && run.stage === "validator") {
    return (
      <div className="vl-note" role="status">
        {run.rewrite ? <RewriteProgressLine rewrite={run.rewrite} /> : "본문을 검증하는 중입니다"}
      </div>
    );
  }
  const report = state?.report;
  const failure = state?.status === "failed" && (
    <ErrorState
      message={`검증 결과를 읽지 못했습니다: ${state.error}`}
      onRetry={() => void loadValidations(articleId)}
    />
  );
  if (!report) {
    if (failure) return failure;
    if (state?.status === "ready") return <div className="empty">아직 검증하지 않은 글입니다</div>;
    return <LoadingSpinner message="검증 결과를 불러오는 중..." />;
  }

  return (
    <div>
      {failure}
      <ValidationStats summary={report.summary} />
      <RewriteNote rewrite={report.rewrite} />
      {VALIDATION_CATEGORIES.map(({ key, title, note }) => {
        const items = report.validations.filter((v) => v.category === key);
        if (items.length === 0) return null;
        const passed = items.filter((v) => v.passed).length;
        return (
          <div key={key} className="vl-section">
            <div className="vl-section-title">
              {title} <span className="pill">{note}</span>
              <span className="vl-count">
                {passed}/{items.length}
              </span>
            </div>
            {items.map((v, i) => (
              <ValidationRow key={`${v.item}-${i}`} item={v} />
            ))}
          </div>
        );
      })}
    </div>
  );
}
