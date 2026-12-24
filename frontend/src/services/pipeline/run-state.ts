import { isGateKey, isStageKey } from "../../constants/pipeline-stages";
import type { GateKey, StageKey } from "../../constants/pipeline-stages";
import { PIPELINE } from "../../constants/ui";
import { plainHeading } from "../sections";
import type { PipelineEvent, PipelineRun, PipelineRunLog, RunStatus } from "../../types/pipeline";

export interface SectionProgress {
  totalSections: number;
  completedSections: number;
  currentSection: number;
  currentHeading: string;
  /** drawing 은 섹션을 다 쓰고 그림을 그리는 중 */
  status: "writing" | "drawing" | "done";
}

/** 자료를 찾는 곳 한 군데의 결과 */
export interface SourceResult {
  count: number;
  /** 찾는 데 실패한 이유. 찾았으면 빈 글자 — 0건과 구분한다. */
  error: string;
}

/** 걸린 섹션이나 사람이 고른 섹션을 고쳐 쓰는 중 */
export interface RewriteProgress {
  /** 최종 검수에서 적은 요청대로 고치는 중. 아니면 기준에 못 미쳐 스스로 고친다. */
  requested: boolean;
  attempt: number;
  maxAttempts: number;
  totalSections: number;
  completedSections: number;
  /** 방금 끝난 섹션. 아직 없으면 빈 글자. */
  heading: string;
  /** 섹션을 다 고치고 그림을 맞추는 중. 이때 totalSections 는 살펴볼 그림의 수다. */
  drawing: boolean;
}

/** 글 하나의 실행 상태. 글마다 따로 둔다 — 여러 글을 오가도 진행이 섞이지 않는다. */
export interface ArticleRun {
  runId: number | null;
  stage: StageKey | null;
  status: RunStatus | null;
  /** 지금 단계를 시작한 시각 */
  stageStartedAt: string | null;
  /** 단계마다 실제로 일한 시간(초) */
  stageSeconds: Readonly<Record<string, number>>;
  events: readonly PipelineEvent[];
  /** 자료를 찾는 곳 → 결과. 아직 찾는 중인 곳은 없다. */
  research: Readonly<Record<string, SourceResult>>;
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
  stageStartedAt: null,
  stageSeconds: {},
  events: [],
  research: {},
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
    status: data.status === "writing" || data.status === "drawing" ? data.status : "done",
  };
}

function rewriteProgressOf({ data }: PipelineEvent): RewriteProgress {
  return {
    requested: data.requested === true,
    attempt: Number(data.rewrite_attempt ?? 1),
    maxAttempts: Number(data.max_rewrites ?? 1),
    totalSections: Number(data.total_sections ?? 0),
    completedSections: Number(data.completed_sections ?? 0),
    heading: String(data.section_heading ?? ""),
    drawing: data.status === "drawing",
  };
}

function withSource(run: ArticleRun, { data }: PipelineEvent): ArticleRun["research"] {
  if (typeof data.source !== "string") return run.research;
  const result = { count: Number(data.count ?? 0), error: String(data.error ?? "") };
  return { ...run.research, [data.source]: result };
}

function withStageTime(run: ArticleRun, { stage, data }: PipelineEvent): ArticleRun["stageSeconds"] {
  const seconds = data?.stage_seconds;
  return typeof seconds === "number" ? { ...run.stageSeconds, [stage]: seconds } : run.stageSeconds;
}

/** 서버 이벤트 하나를 실행 상태에 반영한다. 실시간 수신과 다시 불러오기가 함께 쓴다. */
export function applyEvent(run: ArticleRun, event: PipelineEvent): ArticleRun {
  const next: ArticleRun = {
    ...run,
    runId: runIdOf(event) ?? run.runId,
    stageSeconds: withStageTime(run, event),
    events: [...run.events, event].slice(-PIPELINE.MAX_EVENTS),
  };
  const stage = isStageKey(event.stage) ? event.stage : run.stage;

  switch (event.event_type) {
    case "stage_start":
      return {
        ...next,
        stage,
        status: "running",
        stageStartedAt: event.created_at,
        research: stage === "researcher" ? {} : run.research,
        sectionProgress: null,
        rewrite: null,
        error: null,
      };
    case "stage_progress":
      if (event.stage === "researcher") return { ...next, research: withSource(run, event) };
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
    stageSeconds: run.stage_durations,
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

/** 모델이 항목을 빠뜨려도 화면이 비지 않게 채운다. 번호는 서버와 같이 순서로 매긴다. */
function toSection(raw: Partial<OutlineSection>, index: number): OutlineSection {
  const number = index + 1;
  return {
    ...raw,
    section_number: number,
    heading: plainHeading(raw.heading ?? "") || `섹션 ${number}`,
    key_points: raw.key_points ?? [],
  };
}

const hasOutline = ({ data }: PipelineEvent) => Array.isArray(data?.outline);

function toOutline({ data }: PipelineEvent): Outline {
  return {
    sections: (data.outline as Partial<OutlineSection>[]).map(toSection),
    totalWords: Number(data.estimated_total_words ?? 0),
  };
}

/** 가장 최근 이벤트에 실린 아웃라인. 아직 없으면 null. */
export function outlineOf(run: ArticleRun): Outline | null {
  const latest = lastEvent(run.events, hasOutline);
  return latest ? toOutline(latest) : null;
}

export interface OutlineRevision {
  readonly request: string;
  /** 요청하기 전의 아웃라인. 기록이 남지 않았으면 null. */
  readonly before: Outline | null;
}

/** 지금 아웃라인이 사람의 요청으로 다시 짠 것이면 그 요청과 앞선 아웃라인. 처음 짠 것이면 null. */
export function outlineRevisionOf(run: ArticleRun): OutlineRevision | null {
  const drafts = run.events.filter(
    (e) => e.event_type === "stage_complete" && e.stage === "outliner" && hasOutline(e),
  );
  const request = drafts[drafts.length - 1]?.data.feedback;
  if (typeof request !== "string" || request === "") return null;
  const before = drafts[drafts.length - 2];
  return { request, before: before ? toOutline(before) : null };
}

/** 이번 실행에서 모은 자료의 수. 아직 다 모으지 않았으면 undefined. */
export function foundReferences(run: ArticleRun): number | undefined {
  const count = lastEvent(
    run.events,
    (e) => e.event_type === "stage_complete" && e.stage === "researcher",
  )?.data?.total_count;
  return typeof count === "number" ? count : undefined;
}
