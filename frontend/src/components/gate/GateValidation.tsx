import { EmptyState } from "../common/EmptyState";
import { ValidationOverview } from "../validation/ValidationOverview";
import { ValidationRow } from "../validation/ValidationRow";
import { ValidationView } from "../validation/ValidationView";

interface GateValidationProps {
  articleId: number;
  /** 통과한 항목을 볼지, 사람이 확인해야 할 항목을 볼지. */
  passed: boolean;
  onSection: (section: number) => void;
}

export function GateValidation({ articleId, passed, onSection }: GateValidationProps) {
  return (
    <ValidationView articleId={articleId}>
      {(report, just) => {
        const items = report.validations.filter((v) => v.passed === passed);
        return (
          <section aria-label={passed ? "통과한 항목" : "확인이 필요한 항목"}>
            {!passed && (
              <ValidationOverview
                articleId={articleId}
                report={report}
                just={just}
                onSection={onSection}
              />
            )}
            {items.length === 0 && (
              <EmptyState>
                {passed ? "통과한 항목이 없습니다" : "확인이 필요한 항목이 없습니다"}
              </EmptyState>
            )}
            {items.map((v, i) => (
              <ValidationRow key={`${v.item}-${i}`} item={v} onSection={onSection} />
            ))}
          </section>
        );
      }}
    </ValidationView>
  );
}
