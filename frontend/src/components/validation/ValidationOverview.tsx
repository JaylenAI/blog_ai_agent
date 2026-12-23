import { revalidate } from "../../services/pipeline/run-actions";
import { isBusy } from "../../services/pipeline/run-state";
import { useActiveRun } from "../../stores/pipeline-store";
import type { ValidationReport } from "../../types/pipeline";
import { Button } from "../common/Button";
import { RevisionNote } from "./RevisionNote";
import { RewriteNote } from "./RewriteNote";
import { ValidationScore } from "./ValidationScore";

interface ValidationOverviewProps {
  articleId: number;
  report: ValidationReport;
  just: boolean;
  onSection?: (section: number) => void;
}

/** 항목을 보기 전에 알아야 하는 것 — 지금 본문의 결과인지, 몇 점인지, 무엇을 고쳐 썼는지. */
export function ValidationOverview({ articleId, report, just, onSection }: ValidationOverviewProps) {
  const busy = isBusy(useActiveRun());
  return (
    <>
      {report.outdated && (
        <div className="vl-note" data-tone="warn" role="note">
          <div>검증한 뒤에 본문이 바뀌었습니다. 아래는 바뀌기 전 본문의 결과입니다.</div>
          <Button size="sm" disabled={busy} onClick={() => void revalidate(articleId)}>
            다시 검증
          </Button>
        </div>
      )}
      <ValidationScore summary={report.summary} just={just} />
      {report.revision && <RevisionNote revision={report.revision} onSection={onSection} />}
      {report.rewrite && <RewriteNote rewrite={report.rewrite} onSection={onSection} />}
    </>
  );
}
