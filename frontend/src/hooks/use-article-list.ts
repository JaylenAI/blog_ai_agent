import { useCallback, useEffect, useMemo } from "react";
import { api } from "../api/client";
import { dataOf } from "../api/response";
import { ARTICLE_LIST } from "../constants/ui";
import { useArticleStore } from "../stores/article-store";
import type { ArticlePage, ArticleQuery, ArticleStats } from "../types/article";
import { useLoaded, type Loaded } from "./use-loaded";

/** 조건에 맞는 글 한 쪽. 글이 바뀌면 스스로 다시 읽는다. 조건이 아직 없으면(null) 기다린다. */
export function useArticleList(query: ArticleQuery | null): Loaded<ArticlePage> {
  const revision = useArticleStore((s) => s.revision);
  const rememberNames = useArticleStore((s) => s.rememberNames);
  // 화면이 다시 그려질 때마다 새 객체가 오므로 내용으로 비교한다.
  const key = JSON.stringify(query);
  const load = useMemo(() => {
    const conditions = JSON.parse(key) as ArticleQuery | null;
    return conditions && ((signal: AbortSignal) => dataOf(api.articles.list(conditions, signal)));
  }, [key]);
  const loaded = useLoaded(load, revision);
  const { data, reload } = loaded;

  useEffect(() => {
    if (data) rememberNames(data.items);
  }, [data, rememberNames]);

  const waitingForIndex = Boolean(query?.q) && data?.indexing === true;
  useEffect(() => {
    if (!waitingForIndex) return;
    const timer = setTimeout(reload, ARTICLE_LIST.INDEXING_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [waitingForIndex, data, reload]);

  return loaded;
}

/** 상태마다 몇 편인지. 검색어를 주면 찾은 글만 센다. */
export function useArticleStats(q: string): Loaded<ArticleStats> {
  const load = useCallback((signal: AbortSignal) => dataOf(api.articles.stats(q, signal)), [q]);
  return useLoaded(
    load,
    useArticleStore((s) => s.revision),
  );
}
