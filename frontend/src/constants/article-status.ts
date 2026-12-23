import { ArticleStatusSchema } from "../api/schemas";
import type { ArticleStatus } from "../types/article";
import type { StatusDisplay, StatusGroup } from "./status";

export const ARTICLE_STATUS: Record<ArticleStatus, StatusDisplay> = {
  draft: { label: "초안", tone: "draft" },
  researching: { label: "자료 수집 중", tone: "active" },
  outlining: { label: "아웃라인 작성 중", tone: "active" },
  gate_one: { label: "아웃라인 검수 대기", tone: "review" },
  generating: { label: "생성 중", tone: "active" },
  validating: { label: "검증 중", tone: "active" },
  review: { label: "검수 대기", tone: "review" },
  ready: { label: "발행 준비 완료", tone: "ready" },
  published: { label: "발행 완료", tone: "done" },
  failed: { label: "실패", tone: "failed" },
};

export const ARTICLE_STATUSES: readonly ArticleStatus[] = ArticleStatusSchema.options;

export const ARTICLE_STATUS_GROUPS: readonly StatusGroup<ArticleStatus>[] = [
  { id: "draft", label: "초안", statuses: ["draft"] },
  {
    id: "writing",
    label: "작성 중",
    statuses: ["researching", "outlining", "generating", "validating"],
  },
  { id: "review", label: "검수 대기", statuses: ["gate_one", "review"] },
  { id: "ready", label: "발행 준비", statuses: ["ready"] },
  { id: "published", label: "발행 완료", statuses: ["published"] },
  { id: "failed", label: "실패", statuses: ["failed"] },
];

/** 사이드바의 두 묶음. */
export const PUBLISHED: readonly string[] = ["published"];
export const UNPUBLISHED: readonly string[] = ARTICLE_STATUS_GROUPS.map(({ id }) => id).filter(
  (id) => !PUBLISHED.includes(id),
);

/** 사람이 직접 고를 수 있는 상태. 나머지는 생성 과정이 정한다. */
export const EDITABLE_STATUSES: readonly ArticleStatus[] = ["draft", "ready", "published"];
