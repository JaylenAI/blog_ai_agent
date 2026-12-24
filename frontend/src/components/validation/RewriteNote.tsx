import type { RewriteSummary } from "../../types/pipeline";
import { SectionLinks } from "./SectionLinks";

const percent = (score: number) => `${Math.round(score * 100)}%`;

interface RewriteNoteProps {
  rewrite: RewriteSummary;
  onSection?: (section: number) => void;
}

/** 검증 기준에 못 미친 본문을 스스로 고쳐 쓴 결과. 원문을 두었으면 그 이유를 알린다. */
export function RewriteNote({ rewrite, onSection }: RewriteNoteProps) {
  return (
    <div className="vl-note" role="note">
      {rewrite.sections.length > 0 && (
        <div>
          기준에 못 미친 섹션을 스스로 고쳐 써서 통과율이 {percent(rewrite.score_before)}에서{" "}
          {percent(rewrite.score_after)}로 올랐습니다. 고치기 전 본문은 히스토리 탭에 있습니다.
        </div>
      )}
      {rewrite.kept_reason && (
        <div>
          {rewrite.attempts}번째 시도: {rewrite.kept_reason}
        </div>
      )}
      <SectionLinks sections={rewrite.sections} onSelect={onSection} />
    </div>
  );
}
