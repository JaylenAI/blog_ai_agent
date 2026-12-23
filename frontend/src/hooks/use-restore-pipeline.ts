import { useEffect, useRef } from "react";
import { api } from "../api/client";
import { fromServerRun, waitingGate } from "../services/pipeline/run-state";
import { useArticleStore } from "../stores/article-store";
import { usePipelineStore } from "../stores/pipeline-store";

/** 새로고침 뒤 진행 중이던 실행과 검수 대기를 되살린다. */
async function restoreActiveRun(): Promise<void> {
  const res = await api.pipeline.getActiveRun();
  if (!res.success || !res.data) return;

  const run = res.data;
  const state = fromServerRun(run);
  usePipelineStore.getState().setRun(run.article_id, state);

  const articleRes = await api.articles.get(run.article_id);
  if (!articleRes.success || !articleRes.data) return;
  const { setActiveArticle, openGateModal } = useArticleStore.getState();
  setActiveArticle(articleRes.data);

  const gate = waitingGate(state);
  if (gate) openGateModal({ gate, runId: run.id, articleId: run.article_id });
}

export function useRestorePipeline() {
  const didRestore = useRef(false);

  useEffect(() => {
    if (didRestore.current) return;
    didRestore.current = true;
    restoreActiveRun().catch((err: unknown) => {
      if (import.meta.env.DEV) console.warn("진행 중인 실행을 되살리지 못했습니다:", err);
    });
  }, []);
}
