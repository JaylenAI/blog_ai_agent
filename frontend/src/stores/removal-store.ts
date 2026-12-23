import { create } from "zustand";
import type { Article } from "../types/article";

/** 지우기로 한 글. */
export interface Removal {
  article: Article;
  /** waiting 은 곧 지운다. held 는 되돌리기를 살피는 동안 멈춘 것이다. gone 은 되돌릴 수 없다. */
  phase: "waiting" | "held" | "gone";
  /** 열어 둔 글이었는지. 되돌리면 다시 연다. */
  wasOpen: boolean;
}

type Removals = Readonly<Record<number, Removal>>;

interface RemovalState {
  removals: Removals;
  put: (removal: Removal) => void;
  drop: (articleId: number) => void;
}

export const useRemovalStore = create<RemovalState>((set) => ({
  removals: {},
  put: (removal) => set((s) => ({ removals: { ...s.removals, [removal.article.id]: removal } })),
  drop: (articleId) =>
    set((s) => {
      const rest = { ...s.removals };
      delete rest[articleId];
      return { removals: rest };
    }),
}));

/** 지운 글의 번호를 새 글이 다시 쓸 수 있다. 만든 때까지 같아야 그 글이다. */
export function removalOf(removals: Removals, article: Article): Removal | null {
  const removal = removals[article.id];
  return removal?.article.created_at === article.created_at ? removal : null;
}
