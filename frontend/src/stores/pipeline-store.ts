import { create } from "zustand";
import {
  EMPTY_RUN,
  applyEvent,
  type ArticleRun,
} from "../services/pipeline/run-state";
import type { ValidationState } from "../services/pipeline/validations";
import type { PipelineEvent } from "../types/pipeline";
import { useArticleStore } from "./article-store";

interface PipelineState {
  /** 글 id → 실행 상태 */
  runs: Readonly<Record<number, ArticleRun>>;
  /** 글 id → 검증 결과. 아직 읽지 않은 글은 없다. */
  validations: Readonly<Record<number, ValidationState | undefined>>;

  setRun: (articleId: number, run: ArticleRun) => void;
  patchRun: (articleId: number, patch: Partial<ArticleRun>) => void;
  addEvent: (articleId: number, event: PipelineEvent) => void;
  setValidation: (articleId: number, state: ValidationState) => void;
  reset: () => void;
}

const INITIAL: Pick<PipelineState, "runs" | "validations"> = {
  runs: {},
  validations: {},
};

export const usePipelineStore = create<PipelineState>((set) => ({
  ...INITIAL,

  setRun: (articleId, run) =>
    set((s) => ({ runs: { ...s.runs, [articleId]: run } })),
  patchRun: (articleId, patch) =>
    set((s) => ({
      runs: {
        ...s.runs,
        [articleId]: { ...(s.runs[articleId] ?? EMPTY_RUN), ...patch },
      },
    })),
  addEvent: (articleId, event) =>
    set((s) => ({
      runs: {
        ...s.runs,
        [articleId]: applyEvent(s.runs[articleId] ?? EMPTY_RUN, event),
      },
    })),
  setValidation: (articleId, state) =>
    set((s) => ({ validations: { ...s.validations, [articleId]: state } })),
  reset: () => set(INITIAL),
}));

/** 지금 열어 둔 글의 실행 상태. 실행한 적이 없으면 EMPTY_RUN. */
export function useActiveRun(): ArticleRun {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  return usePipelineStore((s) =>
    articleId === undefined ? EMPTY_RUN : (s.runs[articleId] ?? EMPTY_RUN),
  );
}

export function useValidation(articleId: number | undefined): ValidationState | undefined {
  return usePipelineStore((s) =>
    articleId === undefined ? undefined : s.validations[articleId],
  );
}
