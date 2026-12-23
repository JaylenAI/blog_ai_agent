import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { useToastStore } from "../../stores/toast-store";
import type { PipelineRun } from "../../types/pipeline";
import { reloadArticle } from "../article-actions";
import { applyRunEffects } from "./run-effects";
import { fromLog, isBusy, lastEvent, waitingGate, withServerRun } from "./run-state";
import { isFollowing, resumeListening } from "./run-stream";

/** 저장된 진행 기록으로 글의 실행 상태를 되살리고, 아직 도는 중이면 이어 듣는다. */
async function restoreRun({ id, article_id: articleId }: PipelineRun): Promise<void> {
  const { data: log } = await api.pipeline.getLog(id);
  if (!log || isFollowing(articleId)) return;

  const { setRun, addEvent, patchRun } = usePipelineStore.getState();
  const state = fromLog(log);
  setRun(articleId, state);
  if (!isBusy(state)) return;
  // 열지 않은 글의 소식도 제목으로 알린다.
  if (!useArticleStore.getState().names[articleId]) {
    await reloadArticle(articleId).catch(() => undefined);
  }

  resumeListening(articleId, id, lastEvent(log.events)?.id ?? 0, {
    onEvent: (event) => {
      addEvent(articleId, event);
      applyRunEffects(articleId, event);
    },
    onReconnecting: (reconnecting) => patchRun(articleId, { reconnecting }),
    onSettled: (run) => patchRun(articleId, withServerRun(run)),
  })
    .then(() => reloadArticle(articleId))
    .catch((err: unknown) => {
      const message = `진행 상황을 이어 받지 못했습니다: ${reasonOf(err)}`;
      useToastStore.getState().addToast({ type: "error", message });
    });
}

/** 열어 둔 글의 마지막 실행. 이미 알고 있으면 다시 묻지 않는다. */
export async function restoreArticleRun(articleId: number): Promise<void> {
  if (usePipelineStore.getState().runs[articleId]) return;
  const { data: runs } = await api.pipeline.listRuns(articleId);
  const latest = runs?.find((run) => run.kind === "article");
  if (!latest || usePipelineStore.getState().runs[articleId]) return;
  await restoreRun(latest);
}

/** 새로고침 뒤 돌고 있거나 검수를 기다리는 실행을 모두 되살리고, 가장 최근 글을 연다. */
export async function restoreActiveRuns(): Promise<void> {
  const { data } = await api.pipeline.getActiveRuns();
  const runs = data?.filter((run) => run.kind === "article") ?? [];
  await Promise.all(runs.map(restoreRun));

  const latest = runs[0];
  if (!latest) return;
  const articleId = latest.article_id;
  const { data: article } = await api.articles.get(articleId);
  if (!article) return;
  const { setActiveArticle, openGateModal } = useArticleStore.getState();
  setActiveArticle(article);

  const state = usePipelineStore.getState().runs[articleId];
  const gate = state ? waitingGate(state) : null;
  if (gate) openGateModal({ gate, runId: latest.id, articleId });
}
