import type { RewriteProgress } from "../../services/pipeline/run-state";
import { ProgressLine } from "../common/ProgressLine";

function describe(rewrite: RewriteProgress) {
  const { requested, attempt, maxAttempts, completedSections, totalSections, heading } = rewrite;
  if (rewrite.drawing) return `그림 ${totalSections}장을 고친 글에 맞추는 중`;
  const what = requested
    ? "요청대로 섹션 고치는 중"
    : `기준에 못 미친 섹션 고쳐 쓰는 중 (${attempt}/${maxAttempts}회)`;
  const finished = heading && ` · 방금 끝난 섹션: ${heading}`;
  return `${what} · ${completedSections}/${totalSections}개${finished}`;
}

/** 섹션을 고쳐 쓰는 진행 */
export function RewriteProgressLine({ rewrite }: { rewrite: RewriteProgress }) {
  if (rewrite.totalSections === 0) return null;
  return (
    <ProgressLine
      text={describe(rewrite)}
      done={rewrite.completedSections}
      total={rewrite.totalSections}
    />
  );
}
