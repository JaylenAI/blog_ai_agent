import { useCallback, useEffect, useState } from "react";
import { reasonOf } from "../../api/errors";
import { reloadContent } from "../../services/pipeline/run-effects";
import { useArticleStore } from "../../stores/article-store";
import { ErrorState } from "../common/ErrorState";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../editor/LazyMarkdownRenderer";

export function ContentPreview() {
  const content = useArticleStore((s) => s.articleContent);
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(() => {
    if (articleId === undefined) return;
    setFailure(null);
    reloadContent(articleId).catch((err: unknown) => setFailure(reasonOf(err)));
  }, [articleId]);

  useEffect(() => {
    if (!content) load();
  }, [content, load]);

  return (
    <div className="gate-content">
      {content ? (
        <MarkdownRenderer content={content} articleId={articleId} />
      ) : failure !== null ? (
        <ErrorState message={`본문을 불러오지 못했습니다: ${failure}`} onRetry={load} />
      ) : (
        <p className="gate-content-loading">콘텐츠를 불러오는 중...</p>
      )}
    </div>
  );
}
