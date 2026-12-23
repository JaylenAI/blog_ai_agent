import { ArticleStatusSchema } from "../api/schemas";
import type { ArticleStatus } from "../types/article";

interface StatusDisplay {
  label: string;
  /** 색을 고르는 CSS 클래스 이름. */
  tone: "draft" | "active" | "review" | "ready" | "done" | "failed";
}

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

/** 사이드바의 「Drafts」 에 모으는 상태. */
export const UNPUBLISHED: readonly ArticleStatus[] = ARTICLE_STATUSES.filter(
  (status) => status !== "published",
);

/** 사람이 직접 고를 수 있는 상태. 나머지는 생성 과정이 정한다. */
export const EDITABLE_STATUSES: readonly ArticleStatus[] = ["draft", "ready", "published"];
