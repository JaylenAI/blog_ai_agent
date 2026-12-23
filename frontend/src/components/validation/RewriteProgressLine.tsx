import type { RewriteProgress } from "../../services/pipeline/run-state";
import { ProgressLine } from "../common/ProgressLine";

/** 기준에 못 미친 섹션을 고쳐 쓰는 진행 */
export function RewriteProgressLine({ rewrite }: { rewrite: RewriteProgress }) {
  const { attempt, maxAttempts, completedSections, totalSections, heading } = rewrite;
  if (totalSections === 0) return null;
  const finished = heading && ` · 방금 끝난 섹션: ${heading}`;
  return (
    <ProgressLine
      text={`기준에 못 미친 섹션 고쳐 쓰는 중 (${attempt}/${maxAttempts}회) · ${completedSections}/${totalSections}개${finished}`}
      done={completedSections}
      total={totalSections}
    />
  );
}
