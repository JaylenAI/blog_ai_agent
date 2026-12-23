import { create } from "zustand";
import {
  EMPTY_RUN,
  applyEvent,
  type ArticleRun,
} from "../services/pipeline/run-state";
import type {
  PipelineEvent,
  ValidationItem,
  ValidationSummary,
} from "../types/pipeline";
import { useArticleStore } from "./article-store";

interface PipelineState {
  /** 글 id → 실행 상태 */
  runs: Readonly<Record<number, ArticleRun>>;
  validations: ValidationItem[];
  validationSummary: ValidationSummary | null;

  setRun: (articleId: number, run: ArticleRun) => void;
  patchRun: (articleId: number, patch: Partial<ArticleRun>) => void;
  addEvent: (articleId: number, event: PipelineEvent) => void;
  setValidations: (items: ValidationItem[], summary: ValidationSummary) => void;
  reset: () => void;
}

const INITIAL: Pick<PipelineState, "runs" | "validations" | "validationSummary"> = {
  runs: {},
  validations: [],
  validationSummary: null,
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
  setValidations: (items, summary) =>
    set({ validations: items, validationSummary: summary }),
  reset: () => set(INITIAL),
}));

/** 지금 열어 둔 글의 실행 상태. 실행한 적이 없으면 EMPTY_RUN. */
export function useActiveRun(): ArticleRun {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  return usePipelineStore((s) =>
    articleId === undefined ? EMPTY_RUN : (s.runs[articleId] ?? EMPTY_RUN),
  );
}
