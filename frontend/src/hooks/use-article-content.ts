import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { reasonOf } from "../api/errors";
import { useArticleStore } from "../stores/article-store";

/** 연 글의 본문을 읽는다. 읽는 사이 다른 글을 열거나 목록으로 가면 버린다. */
export function useArticleContent(articleId: number) {
  const setArticleContent = useArticleStore((s) => s.setArticleContent);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setFailure(null);
    api.articles
      .getContent(articleId)
      .then((content) => {
        if (current) setArticleContent(content);
      })
      .catch((err: unknown) => {
        if (current) setFailure(reasonOf(err));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [articleId, attempt, setArticleContent]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { loading, failure, reload };
}
