import { isGateKey, isStageKey, stageInfo } from "../../constants/pipeline-stages";
import type { GateKey, StageKey } from "../../constants/pipeline-stages";
import { PIPELINE } from "../../constants/ui";
import type { PipelineEvent, PipelineRun, PipelineRunLog, RunStatus } from "../../types/pipeline";

export interface SectionProgress {
  totalSections: number;
  completedSections: number;
  currentSection: number;
  currentHeading: string;
  status: "writing" | "done";
}

/** 검증 기준에 못 미쳐 걸린 섹션을 고쳐 쓰는 중 */
export interface RewriteProgress {
  attempt: number;
  maxAttempts: number;
  totalSections: number;
  completedSections: number;
  /** 방금 끝난 섹션. 아직 없으면 빈 글자. */
  heading: string;
}

/** 글 하나의 실행 상태. 글마다 따로 둔다 — 여러 글을 오가도 진행이 섞이지 않는다. */
export interface ArticleRun {
  runId: number | null;
  stage: StageKey | null;
  status: RunStatus | null;
  events: readonly PipelineEvent[];
  sectionProgress: SectionProgress | null;
  rewrite: RewriteProgress | null;
  error: string | null;
  /** 연결이 끊겨 다시 잇는 중. 서버에서는 계속 돌고 있다. */
  reconnecting: boolean;
}

export const EMPTY_RUN: ArticleRun = {
  runId: null,
  stage: null,
  status: null,
  events: [],
  sectionProgress: null,
  rewrite: null,
  error: null,
  reconnecting: false,
};

/** 멈춘 단계부터 이어 갈 수 있는 상태 */
export const RESUMABLE: ReadonlySet<RunStatus> = new Set(["failed", "interrupted", "cancelled"]);

export function isBusy(run: ArticleRun): boolean {
  return run.status === "pending" || run.status === "running";
}

export function canResume(run: ArticleRun): boolean {
  return run.runId !== null && run.status !== null && RESUMABLE.has(run.status);
}

export function waitingGate(run: ArticleRun): GateKey | null {
  return run.status === "paused" && isGateKey(run.stage) ? run.stage : null;
}

export function runIdOf(event: PipelineEvent): number | null {
  const id = event.data?.run_id;
  return typeof id === "number" ? id : null;
}

function sectionProgressOf(event: PipelineEvent): SectionProgress {
  const { data } = event;
  const completed = Number(data.completed_sections ?? 0);
  return {
    totalSections: Number(data.total_sections ?? 0),
    completedSections: completed,
    currentSection: Number(data.current_section ?? completed),
    currentHeading: String(data.section_heading ?? ""),
    status: data.status === "writing" ? "writing" : "done",
  };
}

function rewriteProgressOf({ data }: PipelineEvent): RewriteProgress {
  return {
    attempt: Number(data.rewrite_attempt ?? 1),
    maxAttempts: Number(data.max_rewrites ?? 1),
    totalSections: Number(data.total_sections ?? 0),
    completedSections: Number(data.completed_sections ?? 0),
    heading: String(data.section_heading ?? ""),
  };
}

/** 서버 이벤트 하나를 실행 상태에 반영한다. 실시간 수신과 다시 불러오기가 함께 쓴다. */
export function applyEvent(run: ArticleRun, event: PipelineEvent): ArticleRun {
  const next: ArticleRun = {
    ...run,
    runId: runIdOf(event) ?? run.runId,
    events: [...run.events, event].slice(-PIPELINE.MAX_EVENTS),
  };
  const stage = isStageKey(event.stage) ? event.stage : run.stage;

  switch (event.event_type) {
    case "stage_start":
      return {
        ...next,
        stage,
        status: "running",
        sectionProgress: null,
        rewrite: null,
        error: null,
      };
    case "stage_progress":
      if (event.stage === "generator") return { ...next, sectionProgress: sectionProgressOf(event) };
      if (event.stage === "validator") return { ...next, rewrite: rewriteProgressOf(event) };
      return next;
    case "gate_pending":
      return { ...next, stage, status: "paused" };
    case "pipeline_complete":
      return { ...next, status: "completed" };
    case "stage_error":
      return { ...next, stage, status: "failed", error: event.message };
    case "pipeline_error":
      return { ...next, status: "failed", error: event.message };
    case "pipeline_queued":
      return { ...next, stage, status: "pending", error: null };
    case "pipeline_cancelled":
      return { ...next, stage, status: "cancelled" };
    case "pipeline_interrupted":
      return { ...next, stage, status: "interrupted", error: event.message };
    default:
      return next;
  }
}

/** 서버가 기억하는 실행의 지금 상태 */
export function withServerRun(run: PipelineRun): Partial<ArticleRun> {
  const stopped = run.status === "failed" || run.status === "interrupted";
  return {
    runId: run.id,
    stage: isStageKey(run.current_stage) ? run.current_stage : null,
    status: run.status,
    error: stopped ? run.error_message || null : null,
    reconnecting: false,
  };
}

/** 저장된 진행 기록으로 상태를 되살린다. 기록과 상태가 다르면 상태를 따른다. */
export function fromLog({ run, events }: PipelineRunLog): ArticleRun {
  return { ...events.reduce(applyEvent, EMPTY_RUN), ...withServerRun(run) };
}

export interface OutlineSection {
  readonly section_number: number;
  readonly heading: string;
  readonly key_points: readonly string[];
  readonly estimated_words?: number;
  readonly images?: readonly { type: "mmd" | "svg"; caption?: string }[];
}

export interface Outline {
  readonly sections: readonly OutlineSection[];
  readonly totalWords: number;
}

/** 조건에 맞는 가장 최근 이벤트. 조건을 주지 않으면 맨 마지막 이벤트. */
export function lastEvent(
  events: readonly PipelineEvent[],
  matches: (event: PipelineEvent) => boolean = () => true,
): PipelineEvent | undefined {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (event && matches(event)) return event;
  }
  return undefined;
}

const LEADING_NUMBER = /^\d+\.\s*/;

/** 모델이 항목을 빠뜨려도 화면이 비지 않게 채운다. 번호는 서버와 같이 순서로 매긴다. */
function toSection(raw: Partial<OutlineSection>, index: number): OutlineSection {
  const number = index + 1;
  return {
    ...raw,
    section_number: number,
    heading: raw.heading?.replace(LEADING_NUMBER, "") || `섹션 ${number}`,
    key_points: raw.key_points ?? [],
  };
}

/** 가장 최근 이벤트에 실린 아웃라인. 아직 없으면 null. */
export function outlineOf(run: ArticleRun): Outline | null {
  const data = lastEvent(run.events, (e) => Array.isArray(e.data?.outline))?.data;
  if (!data) return null;
  return {
    sections: (data.outline as Partial<OutlineSection>[]).map(toSection),
    totalWords: Number(data.estimated_total_words ?? 0),
  };
}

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
    const { attempt, maxAttempts } = run.rewrite;
    return { text: `Validator · 고쳐 쓰는 중 ${attempt}/${maxAttempts}`, tone: "live" };
  }
  if (isBusy(run) || waitingGate(run)) {
    return { text: stageInfo(run.stage).activeLabel, tone: "live" };
  }
  if (run.status === "failed" || run.status === "interrupted") {
    return { text: `${stageInfo(run.stage).name} · 멈춤`, tone: "failed" };
  }
  if (run.status === "cancelled") {
    return { text: `${stageInfo(run.stage).name} · 취소함`, tone: "failed" };
  }
  if (run.status === "completed") return { text: "발행 준비 완료", tone: "done" };
  return null;
}
