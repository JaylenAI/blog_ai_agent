import { useMemo } from "react";
import { compareOutlines, type OutlineChange } from "../../services/pipeline/outline-diff";
import type { Outline, OutlineRevision, OutlineSection } from "../../services/pipeline/run-state";
import { Badge, type Tone } from "../common/Badge";
import { EmptyState } from "../common/EmptyState";
import { Stat, StatGrid } from "../common/Stat";

const MAX_POINTS = 3;

const CHANGE_MARKS: Record<Exclude<OutlineChange, "same">, { label: string; tone: Tone }> = {
  added: { label: "추가", tone: "success" },
  renamed: { label: "제목 바뀜", tone: "accent" },
  edited: { label: "내용 바뀜", tone: "accent" },
  removed: { label: "빠짐", tone: "danger" },
};

interface OutlinePreviewProps {
  outline: Outline | null;
  /** 요청대로 다시 짠 것이면 이전 아웃라인을 나란히 놓는다. */
  revision: OutlineRevision | null;
}

export function OutlinePreview({ outline, revision }: OutlinePreviewProps) {
  if (!outline || outline.sections.length === 0) {
    return <EmptyState>아웃라인 데이터가 없습니다</EmptyState>;
  }
  return (
    <>
      <StatGrid>
        <Stat label="섹션" value={`${outline.sections.length}개`} />
        <Stat label="예상 분량" value={`${outline.totalWords.toLocaleString()}자`} />
      </StatGrid>
      {revision && (
        <div className="vl-note" role="note">
          요청하신 내용으로 다시 짰습니다.
          <blockquote className="vl-request">{revision.request}</blockquote>
        </div>
      )}
      {revision?.before ? (
        <OutlineComparison before={revision.before} after={outline} />
      ) : (
        <ol className="outline-list">
          {outline.sections.map((section) => (
            <OutlineItem key={section.section_number} section={section} />
          ))}
        </ol>
      )}
    </>
  );
}

function OutlineComparison({ before, after }: { before: Outline; after: Outline }) {
  const diff = useMemo(() => compareOutlines(before, after), [before, after]);
  return (
    <div className="outline-compare">
      <div className="outline-cols">
        <section aria-label="새 아웃라인">
          <h3 className="outline-side">새 아웃라인</h3>
          <ol className="outline-list">
            {diff.after.map(({ section, change }) => (
              <OutlineItem key={section.section_number} section={section} change={change} />
            ))}
          </ol>
        </section>
        <section className="outline-before" aria-label="이전 아웃라인">
          <h3 className="outline-side">이전 아웃라인</h3>
          <ol className="outline-list">
            {diff.before.map(({ section, change }) => (
              <li key={section.section_number} className="outline-item" data-change={change}>
                <span className="outline-num">{section.section_number}.</span>
                <span className="outline-h2">{section.heading}</span>
                <span className="outline-tags">
                  <ChangeMark change={change} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function OutlineItem({ section, change = "same" }: { section: OutlineSection; change?: OutlineChange }) {
  const { section_number: number, heading, key_points: points, images, estimated_words: words } = section;
  const more = points.length - MAX_POINTS;
  return (
    <li className="outline-item" data-change={change}>
      <span className="outline-num">{number}.</span>
      <div>
        <div className="outline-h2">{heading}</div>
        {points.length > 0 && (
          <div className="outline-key">
            {points.slice(0, MAX_POINTS).join(" · ")}
            {more > 0 && ` 외 ${more}건`}
          </div>
        )}
      </div>
      <span className="outline-tags">
        <ChangeMark change={change} />
        {images && images.length > 0 && <Badge>그림 {images.length}</Badge>}
        {words !== undefined && <Badge>{words.toLocaleString()}자</Badge>}
      </span>
    </li>
  );
}

function ChangeMark({ change }: { change: OutlineChange }) {
  if (change === "same") return null;
  const { label, tone } = CHANGE_MARKS[change];
  return <Badge tone={tone}>{label}</Badge>;
}
