import type { RewriteSummary } from "../../types/pipeline";

const percent = (score: number) => `${Math.round(score * 100)}%`;

/** 검증 기준에 못 미친 본문을 스스로 고쳐 쓴 결과. 원문을 두었으면 그 이유를 알린다. */
export function RewriteNote({ rewrite }: { rewrite: RewriteSummary | null }) {
  if (!rewrite) return null;
  const improved = rewrite.sections.length > 0;
  return (
    <div className="vl-note" role="note">
      {improved && (
        <div>
          섹션 {rewrite.sections.join(", ")}을 고쳐 써서 통과율이 {percent(rewrite.score_before)}에서{" "}
          {percent(rewrite.score_after)}로 올랐습니다. 고치기 전 본문은 버전 기록에 있습니다.
        </div>
      )}
      {rewrite.kept_reason && (
        <div>
          {rewrite.attempts}번째 시도: {rewrite.kept_reason}
        </div>
      )}
    </div>
  );
}
