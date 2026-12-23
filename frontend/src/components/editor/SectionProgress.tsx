import { useJustDone } from "../../hooks/use-just-done";
import type { OutlineSection, SectionProgress } from "../../services/pipeline/run-state";
import { sectionText } from "../../services/pipeline/run-text";
import { DoneMark } from "../common/DoneMark";
import { Icons } from "../common/Icons";
import { ProgressLine } from "../common/ProgressLine";

type SectionState = "done" | "writing" | "queued";

const STATE_LABELS: Record<SectionState, string> = {
  done: "생성 완료",
  writing: "작성 중",
  queued: "대기",
};

/** 아웃라인이 나오기 전에 자리를 잡아 두는 섹션 수. */
const PLACEHOLDER_SECTIONS = 6;

type SectionHead = Pick<OutlineSection, "section_number" | "heading">;

function sectionsOf(outline: readonly OutlineSection[]): readonly SectionHead[] {
  if (outline.length > 0) return outline;
  return Array.from({ length: PLACEHOLDER_SECTIONS }, (_, i) => ({ section_number: i + 1, heading: "" }));
}

function SectionSkeleton({ section, state }: { section: SectionHead; state: SectionState }) {
  const justDone = useJustDone(state === "done");
  return (
    <section className="section">
      <h2 className="section-head">
        <span className="num">{section.section_number}.</span>
        <span>{section.heading}</span>
        <span className={`status ${state}`}>
          {state === "done" && <DoneMark s={12} just={justDone} />}
          {state === "writing" && <span className="btn-spin" />}
          {state === "queued" && <span className="d" />}
          {STATE_LABELS[state]}
        </span>
      </h2>
      <div className={`skel ${state}`}>
        <div className="line w90" />
        <div className="line w70" />
        <div className="line w50" />
      </div>
    </section>
  );
}

/** 본문을 쓰기 전 — 자료를 모으고 아웃라인을 짜는 동안. */
export function QueuedSections({ outline }: { outline: readonly OutlineSection[] }) {
  return (
    <>
      {sectionsOf(outline).map((section) => (
        <SectionSkeleton key={section.section_number} section={section} state="queued" />
      ))}
      <div className="slash-hint">
        <Icons.Sparkle s={14} /> 아웃라인을 승인하면 본문을 쓰기 시작합니다.
      </div>
    </>
  );
}

interface GeneratingSectionsProps {
  outline: readonly OutlineSection[];
  progress: SectionProgress | null;
  /** 멈춘 실행이면 쓰던 섹션도 대기로 보인다. */
  running: boolean;
}

/** 본문을 쓰는 동안 — 섹션마다 어디까지 왔는지. */
export function GeneratingSections({ outline, progress, running }: GeneratingSectionsProps) {
  const stateOf = (section: number): SectionState => {
    if (!progress) return "queued";
    if (section <= progress.completedSections) return "done";
    const writing = running && progress.status === "writing" && section === progress.currentSection;
    return writing ? "writing" : "queued";
  };
  return (
    <>
      {running && progress && progress.totalSections > 0 && (
        <div className="section-tally">
          <ProgressLine
            text={sectionText(progress)}
            done={progress.completedSections}
            total={progress.totalSections}
          />
        </div>
      )}
      {sectionsOf(outline).map((section) => (
        <SectionSkeleton
          key={section.section_number}
          section={section}
          state={stateOf(section.section_number)}
        />
      ))}
    </>
  );
}
