import { PAGE_SIZES, type PageSize } from "../constants/lists";
import { STORAGE_KEYS } from "../constants/storage";
import { useArticleStore } from "../stores/article-store";
import {
  EMPTY_LIBRARY_FILTER,
  EMPTY_RUN_FILTER,
  useListStore,
  type LibraryFilter,
  type RunFilter,
} from "../stores/list-store";
import { useUIStore } from "../stores/ui-store";
import { readSaved, save } from "./saved";

/** 글 보관함을 연다. 넘긴 조건 말고는 모두 지운다. */
export function openLibrary(filter: Partial<LibraryFilter> = {}): void {
  useListStore.getState().filterLibrary({ ...EMPTY_LIBRARY_FILTER, ...filter });
  useArticleStore.getState().showList("library");
  useUIStore.getState().setSidebarPanel(null);
}

export function openRuns(filter: Partial<RunFilter> = {}): void {
  useListStore.getState().filterRuns({ ...EMPTY_RUN_FILTER, ...filter });
  useArticleStore.getState().showList("runs");
  useUIStore.getState().setSidebarPanel(null);
}

export function choosePageSize(pageSize: PageSize): void {
  useListStore.getState().setPageSize(pageSize);
  save(STORAGE_KEYS.pageSize, pageSize);
}

/** 지난번에 고른 쪽 크기를 되살린다. */
export function recallPageSize(): void {
  const saved = readSaved(STORAGE_KEYS.pageSize);
  const known = PAGE_SIZES.find(({ value }) => value === saved);
  if (known) useListStore.getState().setPageSize(known.value);
}
