import { useEffect, useRef } from "react";
import { reasonOf } from "../api/errors";
import { restoreActiveRuns, restoreArticleRun } from "../services/pipeline/restore";
import { useArticleStore } from "../stores/article-store";
import { useToastStore } from "../stores/toast-store";

function warn(err: unknown): void {
  useToastStore
    .getState()
    .addToast({ type: "error", message: `진행 상황을 불러오지 못했습니다: ${reasonOf(err)}` });
}

/** 새로고침 뒤에는 진행 중이던 실행을, 글을 열 때는 그 글의 마지막 실행을 되살린다. */
export function useRestorePipeline() {
  const didRestore = useRef(false);
  const articleId = useArticleStore((s) => s.activeArticle?.id);

  useEffect(() => {
    if (didRestore.current) return;
    didRestore.current = true;
    restoreActiveRuns().catch(warn);
  }, []);

  useEffect(() => {
    if (articleId !== undefined) restoreArticleRun(articleId).catch(warn);
  }, [articleId]);
}
