import { Suspense, useEffect } from "react";
import { useArticleContent } from "../../hooks/use-article-content";
import { openAddressedArticle, toastError } from "../../services/article-actions";
import { lazyPart } from "../../services/lazy-part";
import { restoreArticleRun } from "../../services/pipeline/restore";
import { startArticle } from "../../services/pipeline/run-actions";
import { loadValidations } from "../../services/pipeline/validations";
import { useArticleStore, type OpeningArticle } from "../../stores/article-store";
import type { Article } from "../../types/article";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { ErrorState } from "../common/ErrorState";
import { LoadingArea, Pending } from "../common/LoadingArea";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { ArticleSkeleton } from "../editor/ArticleSkeleton";
import { Launcher } from "../editor/Launcher";

const Editor = lazyPart(
  () => import("../editor/Editor"),
  (m) => m.Editor,
);
const LibraryView = lazyPart(
  () => import("../lists/LibraryView"),
  (m) => m.LibraryView,
);
const RunsView = lazyPart(
  () => import("../lists/RunsView"),
  (m) => m.RunsView,
);

/** 본문 자리 — 연 글, 목록, 또는 새 글을 시작하는 화면. */
export function MainView() {
  const view = useArticleStore((s) => s.view);
  const article = useArticleStore((s) => s.activeArticle);
  const opening = useArticleStore((s) => s.opening);

  // 목록에서 글을 여는 동안에는 목록을 그대로 둔다.
  if (article || (view === "write" && opening)) {
    return (
      <LoadingArea skeleton={<ArticleSkeleton />}>
        {article ? (
          <ArticleView key={article.id} article={article} />
        ) : (
          opening && <OpeningView {...opening} />
        )}
      </LoadingArea>
    );
  }
  if (view === "write") return <Launcher onStart={startArticle} />;
  return (
    <ErrorBoundary key={view}>
      <Suspense fallback={<LoadingSpinner message="목록을 준비하는 중..." />}>
        {view === "library" ? <LibraryView /> : <RunsView />}
      </Suspense>
    </ErrorBoundary>
  );
}

function ArticleView({ article }: { article: Article }) {
  const content = useArticleContent(article.id);

  useEffect(() => {
    void loadValidations(article.id);
    restoreArticleRun(article.id).catch((err: unknown) =>
      toastError("진행 상황을 불러오지 못했습니다", err),
    );
  }, [article.id]);

  if (content.loading) return <Pending message="본문을 불러오는 중" />;
  if (content.failure !== null) {
    return (
      <ErrorState
        message={`본문을 불러오지 못했습니다: ${content.failure}`}
        onRetry={content.reload}
      />
    );
  }
  return (
    <ErrorBoundary>
      <Suspense fallback={<Pending message="본문을 준비하는 중" />}>
        <Editor article={article} />
      </Suspense>
    </ErrorBoundary>
  );
}

/** 글을 여는 중이거나, 열지 못한 화면. */
function OpeningView({ id, failure }: OpeningArticle) {
  if (failure === null) return <Pending message="글을 여는 중" />;
  return (
    <ErrorState
      message={`글을 열지 못했습니다: ${failure}`}
      onRetry={() => void openAddressedArticle(id)}
    />
  );
}
