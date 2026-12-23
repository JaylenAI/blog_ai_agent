import { isStageKey, stageInfo, stageStatus } from "../../constants/pipeline-stages";
import type { PipelineEvent } from "../../types/pipeline";
import { formatDuration } from "../format-time";
import { isBusy, lastEvent, waitingGate, type ArticleRun, type SectionProgress } from "./run-state";

export interface RunLabel {
  text: string;
  tone: "live" | "done" | "failed";
}

/** 상단 표시와 편집기 머리에 쓰는 한 줄 상태. 보여 줄 것이 없으면 null. */
export function runLabel(run: ArticleRun): RunLabel | null {
  if (run.stage === null) return null;
  if (isBusy(run) && run.reconnecting) return { text: "서버에 다시 연결하는 중", tone: "live" };
  if (run.status === "pending" && lastEvent(run.events)?.event_type === "pipeline_queued") {
    return { text: "앞선 글이 끝나기를 기다리는 중", tone: "live" };
  }
  if (isBusy(run) && run.stage === "validator" && run.rewrite) {
    const { requested, attempt, maxAttempts } = run.rewrite;
    if (requested) return { text: "요청대로 고치는 중", tone: "live" };
    return { text: `고쳐 쓰는 중 ${attempt}/${maxAttempts}`, tone: "live" };
  }
  const stage = stageInfo(run.stage);
  if (isBusy(run) || waitingGate(run)) return { text: stageStatus(stage), tone: "live" };
  if (run.status === "failed" || run.status === "interrupted") {
    return { text: `${stage.name} · 멈춤`, tone: "failed" };
  }
  if (run.status === "cancelled") return { text: `${stage.name} · 취소함`, tone: "failed" };
  if (run.status === "completed") return { text: "발행 준비 완료", tone: "done" };
  return null;
}

/** 본문을 어디까지 썼는지 한 줄로. */
export function sectionText(progress: SectionProgress): string {
  const { status, totalSections, completedSections, currentSection, currentHeading } = progress;
  if (status === "drawing") return "본문에 넣을 그림을 그리는 중";
  const heading = currentHeading && ` · ${currentHeading}`;
  return status === "writing"
    ? `섹션 ${currentSection}/${totalSections} 작성 중${heading}`
    : `섹션 ${completedSections}/${totalSections} 완료${heading}`;
}

/** 진행 기록 한 줄. 적을 것이 없는 이벤트는 null. */
export function eventText({ event_type: type, stage: key, message, data }: PipelineEvent): string | null {
  if (type === "pipeline_complete") return "발행 준비 완료";
  if (!isStageKey(key)) return message;
  const stage = stageInfo(key);
  switch (type) {
    case "stage_start":
      return stage.gate ? null : `${stage.name} 시작`;
    case "stage_complete": {
      const seconds = data?.stage_seconds;
      return `${stage.name} 끝${typeof seconds === "number" ? ` · ${formatDuration(seconds)}` : ""}`;
    }
    case "gate_pending":
      return stageStatus(stage);
    case "stage_error":
      return `${stage.name} 실패: ${message}`;
    default:
      return message;
  }
}
