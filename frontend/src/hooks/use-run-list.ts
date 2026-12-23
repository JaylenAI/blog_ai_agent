import { useEffect, useMemo } from "react";
import { api } from "../api/client";
import { dataOf } from "../api/response";
import { RUN_REFRESH_MS } from "../constants/lists";
import { useArticleStore } from "../stores/article-store";
import type { Page } from "../types/article";
import type { PipelineRunListItem, PipelineRunQuery } from "../types/pipeline";
import { useLoaded, type Loaded } from "./use-loaded";

/** 조건에 맞는 실행 기록 한 쪽. 도는 실행이 있으면 끝날 때까지 스스로 다시 읽는다. */
export function useRunList(query: PipelineRunQuery | null): Loaded<Page<PipelineRunListItem>> {
  const revision = useArticleStore((s) => s.revision);
  const key = JSON.stringify(query);
  const load = useMemo(() => {
    const conditions = JSON.parse(key) as PipelineRunQuery | null;
    return conditions && ((signal: AbortSignal) => dataOf(api.pipeline.listRuns(conditions, signal)));
  }, [key]);
  const loaded = useLoaded(load, revision);
  const { data, reload } = loaded;

  const moving = data?.items.some(({ status }) => status === "pending" || status === "running");
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(reload, RUN_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [moving, data, reload]);
  return loaded;
}
