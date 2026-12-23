export type EventType =
  | "stage_start"
  | "stage_complete"
  | "stage_progress"
  | "stage_error"
  | "gate_pending"
  | "pipeline_complete"
  | "pipeline_error";

export interface PipelineEvent {
  event_type: EventType;
  stage: string;
  message: string;
  data: Record<string, unknown>;
}

export type RunStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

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
  current_stage: string;
  status: RunStatus;
  error_message?: string;
  started_at: string | null;
  completed_at: string | null;
}
