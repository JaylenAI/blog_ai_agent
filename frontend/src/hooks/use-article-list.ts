import { useCallback, useEffect } from "react";
import { api } from "../api/client";
import { ARTICLE_LIST } from "../constants/ui";
import { useArticleStore } from "../stores/article-store";
import type { ArticlePage, ArticleQuery, ArticleStats } from "../types/article";
import { useLoaded, type Loaded } from "./use-loaded";

/** 조건에 맞는 글 한 쪽. 글이 바뀌면 스스로 다시 읽는다. */
export function useArticleList(query: ArticleQuery): Loaded<ArticlePage> {
  const revision = useArticleStore((s) => s.revision);
  const rememberNames = useArticleStore((s) => s.rememberNames);
  // 화면이 다시 그려질 때마다 새 객체가 오므로 내용으로 비교한다.
  const key = JSON.stringify(query);
  const load = useCallback(
    (signal: AbortSignal) => api.articles.list(JSON.parse(key) as ArticleQuery, signal),
    [key],
  );
  const loaded = useLoaded(load, revision);
  const { data, reload } = loaded;

  useEffect(() => {
    if (data) rememberNames(data.items);
  }, [data, rememberNames]);

  const waitingForIndex = Boolean(query.q) && data?.indexing === true;
  useEffect(() => {
    if (!waitingForIndex) return;
    const timer = setTimeout(reload, ARTICLE_LIST.INDEXING_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [waitingForIndex, data, reload]);

  return loaded;
}

const loadStats = (signal: AbortSignal) => api.articles.stats(signal);

export function useArticleStats(): Loaded<ArticleStats> {
  return useLoaded(
    loadStats,
    useArticleStore((s) => s.revision),
  );
}
