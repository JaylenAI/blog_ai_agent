import type { RunStatus } from "../types/pipeline";
import type { StatusDisplay, StatusGroup } from "./status";

export const RUN_STATUS: Record<RunStatus, StatusDisplay> = {
  pending: { label: "대기 중", tone: "active" },
  running: { label: "실행 중", tone: "active" },
  paused: { label: "검수 대기", tone: "review" },
  completed: { label: "완료", tone: "done" },
  failed: { label: "실패", tone: "failed" },
  interrupted: { label: "멈춤", tone: "failed" },
  cancelled: { label: "취소", tone: "draft" },
};

export const RUN_STATUS_GROUPS: readonly StatusGroup<RunStatus>[] = [
  { id: "active", label: "진행 중", statuses: ["pending", "running"] },
  { id: "review", label: "검수 대기", statuses: ["paused"] },
  { id: "completed", label: "완료", statuses: ["completed"] },
  { id: "failed", label: "실패 · 멈춤", statuses: ["failed", "interrupted"] },
  { id: "cancelled", label: "취소", statuses: ["cancelled"] },
];

export const RUN_KIND = { article: "글 생성", validation: "재검증" } as const;
