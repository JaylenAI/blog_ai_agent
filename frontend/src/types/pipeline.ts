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
}

export interface ValidationReport {
  validations: ValidationItem[];
  summary: ValidationSummary;
  /** 기준에 못 미쳐 스스로 고쳐 쓴 기록. 고쳐 쓰지 않았으면 null. */
  rewrite: RewriteSummary | null;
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
}

export interface PipelineRunLog {
  run: PipelineRun;
  events: PipelineEvent[];
}
