import { useCallback, useEffect, useState } from "react";
import { reasonOf } from "../../api/errors";
import { reloadContent } from "../../services/article-content";
import { useArticleStore } from "../../stores/article-store";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../editor/LazyMarkdownRenderer";

interface ContentPreviewProps {
  /** 먼저 보여 줄 섹션의 번호(1부터). */
  section?: number;
}

export function ContentPreview({ section }: ContentPreviewProps) {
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

  if (content) return <MarkdownRenderer content={content} articleId={articleId} section={section} />;
  if (failure !== null) {
    return <ErrorState message={`본문을 불러오지 못했습니다: ${failure}`} onRetry={load} />;
  }
  return <LoadingSpinner message="본문을 불러오는 중..." />;
}
