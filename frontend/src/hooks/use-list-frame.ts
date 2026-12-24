import { useEffect, useRef } from "react";
import {
  FIT_ROWS,
  LIST_HEAD_PX,
  LIST_ROW_PX,
  TABLE_MIN_WIDTH,
  type ListShape,
} from "../constants/lists";
import { useListStore } from "../stores/list-store";
import type { Page } from "../types/article";
import { useElementHeight, useElementWidth } from "./use-element-size";
import type { Loaded } from "./use-loaded";

function rowsThatFit(height: number, shape: ListShape): number {
  const rows = Math.floor((height - LIST_HEAD_PX[shape]) / LIST_ROW_PX[shape]);
  return Math.min(FIT_ROWS.max, Math.max(FIT_ROWS.min, rows));
}

/** 목록 칸의 크기를 재서 모양(표 · 두 줄 목록)과 한 쪽에 담을 수를 정한다. */
export function useListFrame() {
  const [frameRef, width] = useElementWidth();
  const [bodyRef, height] = useElementHeight();
  const pageSize = useListStore((s) => s.pageSize);

  const shape: ListShape = width !== null && width < TABLE_MIN_WIDTH ? "cards" : "table";
  const fit = height === null ? null : rowsThatFit(height, shape);
  /** 아직 재지 못했으면 null. 이때는 읽지 않고 기다린다. */
  const limit = pageSize === "fit" ? fit : pageSize;
  return { frameRef, bodyRef, shape, limit };
}

export type ListFrameSize = ReturnType<typeof useListFrame>;

interface PagePosition {
  page: number;
  limit: number | null;
  onPage: (page: number) => void;
}

/** 쪽 번호를 있는 쪽 안에 둔다. 한 쪽에 담는 수가 바뀌면 보던 글이 있는 쪽으로 옮긴다. */
export function useSteadyPage(list: Loaded<Page<unknown>>, { page, limit, onPage }: PagePosition) {
  const shownLimit = useRef(limit);
  useEffect(() => {
    const before = shownLimit.current;
    if (limit === null) return;
    shownLimit.current = limit;
    if (before === null || before === limit || page === 1) return;
    onPage(Math.floor(((page - 1) * before) / limit) + 1);
  }, [limit, page, onPage]);

  const { data, loading } = list;
  useEffect(() => {
    if (loading || !data || data.page !== page || data.items.length > 0 || data.total === 0) return;
    onPage(Math.ceil(data.total / data.limit));
  }, [data, loading, page, onPage]);
}
