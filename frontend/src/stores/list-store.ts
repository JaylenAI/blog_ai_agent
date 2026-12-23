import { create } from "zustand";
import type { PageSize } from "../constants/lists";
import type { ArticleSort } from "../types/article";

export interface RunFilter {
  /** 고른 상태 묶음의 id. 비어 있으면 모든 상태다. */
  groups: readonly string[];
  page: number;
}

export interface LibraryFilter extends RunFilter {
  q: string;
  /** null 이면 검색어가 있는지에 따라 정해진다. */
  sort: ArticleSort | null;
}

export const EMPTY_RUN_FILTER: RunFilter = { groups: [], page: 1 };
export const EMPTY_LIBRARY_FILTER: LibraryFilter = { ...EMPTY_RUN_FILTER, q: "", sort: null };

interface ListState {
  library: LibraryFilter;
  runs: RunFilter;
  pageSize: PageSize;
  /** 조건을 바꾸면 첫 쪽부터 본다. 쪽만 옮기려면 page 를 넘긴다. */
  filterLibrary: (change: Partial<LibraryFilter>) => void;
  filterRuns: (change: Partial<RunFilter>) => void;
  setPageSize: (pageSize: PageSize) => void;
}

export const useListStore = create<ListState>((set) => ({
  library: EMPTY_LIBRARY_FILTER,
  runs: EMPTY_RUN_FILTER,
  pageSize: "fit",
  filterLibrary: (change) => set((s) => ({ library: { ...s.library, page: 1, ...change } })),
  filterRuns: (change) => set((s) => ({ runs: { ...s.runs, page: 1, ...change } })),
  setPageSize: (pageSize) => set({ pageSize }),
}));
