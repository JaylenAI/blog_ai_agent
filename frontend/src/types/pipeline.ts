import type { PageQuery } from "./article";

export type EventType =
  | "stage_start"
  | "stage_complete"
  | "stage_progress"
  | "stage_error"
  | "gate_pending"
  | "pipeline_complete"
  | "pipeline_error"
  /** 앞선 글이 끝나기를 기다린다 */
  | "pipeline_queued"
  | "pipeline_cancelled"
  /** 서버가 꺼져 멈췄다 */
  | "pipeline_interrupted";

export interface PipelineEvent {
  /** 서버가 매긴 순번. 이 다음부터 이어 받을 수 있다. */
  id?: number;
  event_type: EventType;
  stage: string;
  message: string;
  data: Record<string, unknown>;
  created_at: string;
}

export type RunStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

export interface ValidationItem {
  category: "style" | "seo" | "aeo" | "geo";
  item: string;
  passed: boolean;
  score: number;
  message: string;
  /** 고칠 섹션의 번호(1부터). 비어 있으면 글 전체의 문제다. */
  sections: number[];
}

export interface ValidationReport {
  validations: ValidationItem[];
  summary: ValidationSummary;
  /** 기준에 못 미쳐 스스로 고쳐 쓴 기록. 고쳐 쓰지 않았으면 null. */
  rewrite: RewriteSummary | null;
  /** 최종 검수에서 적은 요청을 반영한 기록. 요청하지 않았으면 null. */
  revision: RevisionSummary | null;
  /** 검증한 뒤에 본문이 바뀌었다. */
  outdated: boolean;
}

export interface RewriteSummary {
  attempts: number;
  score_before: number;
  score_after: number;
  /** 바뀐 섹션의 번호(1부터) */
  sections: number[];
  /** 원문을 그대로 두었다면 그 이유 */
  kept_reason: string;
}

export interface RevisionSummary {
  request: string;
  /** 바뀐 섹션의 번호(1부터) */
  sections: number[];
  /** 고친 글에 맞춰 다시 그린 그림의 수 */
  figures: number;
  /** 원문을 그대로 둔 곳이 있다면 그 이유 */
  kept_reason: string;
}

export interface ValidationSummary {
  total: number;
  passed: number;
  failed: number;
  score: number;
  by_category: Record<string, { total: number; passed: number }>;
}

export interface PipelineRun {
  id: number;
  article_id: number;
  /** validation 은 본문을 두고 검증만 다시 한 실행이다. */
  kind: "article" | "validation";
  current_stage: string;
  status: RunStatus;
  error_message?: string;
  started_at: string | null;
  completed_at: string | null;
  /** 단계마다 실제로 일한 시간(초) */
  stage_durations: Record<string, number>;
}

export interface PipelineRunListItem extends PipelineRun {
  article_title: string;
  /** 검수를 기다린 시간은 넣지 않는다. 아직 끝나지 않았으면 null. */
  duration_seconds: number | null;
  /** 멈춘 단계부터 이어 갈 수 있는지. */
  resumable: boolean;
}

/** 비운 조건은 가리지 않는다. */
export interface PipelineRunQuery extends PageQuery {
  article_id?: number;
  kind?: PipelineRun["kind"];
  status?: readonly RunStatus[];
}

export interface PipelineRunLog {
  run: PipelineRun;
  events: PipelineEvent[];
}

/** 글이 어떤 자료와 기준으로 만들어지는지. */
export interface PipelineGuide {
  sources: ResearchSource[];
  /** 이보다 적게 모이면 글을 쓰지 않고 멈춘다. */
  min_references: number;
  checks: CheckItem[];
  /** 발행하기 전에 사람이 직접 확인하는 것. */
  publish_checklist: PublishCheck[];
}

export interface ResearchSource {
  id: string;
  label: string;
  description: string;
}

export interface CheckItem {
  category: ValidationItem["category"];
  item: string;
  /** 규칙으로 재는지, 모델에게 묻는지 */
  by: "rule" | "model";
}

export interface PublishCheck {
  id: string;
  label: string;
  hint: string;
}
