import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { reasonOf } from "../api/errors";
import { useArticleStore } from "../stores/article-store";

/** 연 글의 본문을 읽는다. 읽는 사이 다른 글을 열면 먼저 것은 버린다. */
export function useArticleContent(articleId: number | undefined) {
  const setArticleContent = useArticleStore((s) => s.setArticleContent);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    setFailure(null);
    if (articleId === undefined) return;
    setLoading(true);
    try {
      const content = await api.articles.getContent(articleId);
      if (request === latest.current) setArticleContent(content);
    } catch (err) {
      if (request === latest.current) setFailure(reasonOf(err));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [articleId, setArticleContent]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { loading, failure, reload };
}
