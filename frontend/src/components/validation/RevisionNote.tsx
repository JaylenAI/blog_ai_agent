import type { RevisionSummary } from "../../types/pipeline";
import { SectionLinks } from "./SectionLinks";

interface RevisionNoteProps {
  revision: RevisionSummary;
  onSection?: (section: number) => void;
}

/** 최종 검수에서 적은 요청을 어떻게 반영했는지. */
export function RevisionNote({ revision, onSection }: RevisionNoteProps) {
  const { request, sections, figures, kept_reason: kept } = revision;
  return (
    <div className="vl-note" role="note">
      <div>
        {sections.length > 0
          ? "요청하신 대로 고치고 다시 검증했습니다. 고치기 전 본문은 히스토리 탭에 있습니다."
          : "요청하신 내용으로 바뀐 곳이 없습니다."}
      </div>
      <blockquote className="vl-request">{request}</blockquote>
      {figures > 0 && <div>그림 {figures}장도 고친 글에 맞춰 다시 그렸습니다.</div>}
      {kept && <div>그대로 둔 곳: {kept}</div>}
      <SectionLinks sections={sections} onSelect={onSection} />
    </div>
  );
}
