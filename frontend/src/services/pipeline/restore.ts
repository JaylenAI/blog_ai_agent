import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { useToastStore } from "../../stores/toast-store";
import type { PipelineRun } from "../../types/pipeline";
import { reloadArticle } from "../article-actions";
import { applyRunEffects } from "./run-effects";
import { EMPTY_RUN, fromLog, isBusy, lastEvent, waitingGate, withServerRun } from "./run-state";
import { isFollowing, resumeListening } from "./run-stream";

const restoring = new Map<number, Promise<void>>();

/** 저장된 진행 기록으로 글의 실행 상태를 되살리고, 아직 도는 중이면 이어 듣는다. */
function restoreRun(run: PipelineRun): Promise<void> {
  // 첫 화면에서는 「도는 실행」 과 「연 글의 실행」 을 함께 되살린다. 같은 실행을 두 번 듣지 않는다.
  const already = restoring.get(run.id);
  if (already) return already;
  const work = rebuild(run).finally(() => restoring.delete(run.id));
  restoring.set(run.id, work);
  return work;
}

async function rebuild({ id, article_id: articleId }: PipelineRun): Promise<void> {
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
  const { data } = await api.pipeline.listRuns({ article_id: articleId, kind: "article", limit: 1 });
  if (!data || usePipelineStore.getState().runs[articleId]) return;
  const [latest] = data.items;
  if (latest) await restoreRun(latest);
  else usePipelineStore.getState().setRun(articleId, EMPTY_RUN);
}

/** 돌고 있거나 검수를 기다리는 실행을 모두 되살린다. 최근 것이 앞에 온다. */
export async function restoreActiveRuns(): Promise<readonly PipelineRun[]> {
  const { data } = await api.pipeline.getActiveRuns();
  const runs = data?.filter((run) => run.kind === "article") ?? [];
  await Promise.all(runs.map(restoreRun));
  return runs;
}

/** 그 글이 검수를 기다리고 있으면 검수 창을 연다. */
export function openWaitingGate(articleId: number): void {
  const run = usePipelineStore.getState().runs[articleId];
  const gate = run ? waitingGate(run) : null;
  if (!run || gate === null || run.runId === null) return;
  useArticleStore.getState().openGateModal({ gate, runId: run.runId, articleId });
}
