import { api } from "../../api/client";
import { ApiError, reasonOf } from "../../api/errors";
import { dataOf } from "../../api/response";
import type { StageKey } from "../../constants/pipeline-stages";
import { checklistKey } from "../../constants/storage";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { useToastStore } from "../../stores/toast-store";
import type { ArticleLength } from "../../types/article";
import type { EventType, PipelineEvent } from "../../types/pipeline";
import { openArticle, reloadArticle } from "../article-actions";
import { readSaved, save } from "../saved";
import { restoreArticleRun } from "./restore";
import { applyRunEffects } from "./run-effects";
import { EMPTY_RUN, withServerRun, type ArticleRun } from "./run-state";
import { requestRun } from "./run-stream";
import { loadValidations } from "./validations";

const CONFLICT = 409;

export interface RunOptions {
  autoGateOne: boolean;
  /** 비우면 서버가 주제를 읽고 형식을 정한다. */
  formatId?: string;
  length: ArticleLength;
}

export interface StartOptions extends RunOptions {
  topic: string;
}

function currentRun(articleId: number): ArticleRun {
  return usePipelineStore.getState().runs[articleId] ?? EMPTY_RUN;
}

/**
 * 실행 요청을 보내고 이벤트를 그 글의 상태에 반영한다.
 * 서버가 받아들이지 않으면 요청 전 상태로 되돌린다 — 검수 대기 중이던 글이 사라지지 않는다.
 */
async function follow(
  articleId: number,
  path: string,
  body: unknown,
  pending: ArticleRun,
  onEvent: (event: PipelineEvent) => void = (event) => applyRunEffects(articleId, event),
): Promise<boolean> {
  const { setRun, addEvent, patchRun } = usePipelineStore.getState();
  const before = currentRun(articleId);
  let received = false;
  setRun(articleId, pending);
  try {
    await requestRun(articleId, path, body, {
      onEvent: (event) => {
        received = true;
        addEvent(articleId, event);
        onEvent(event);
      },
      onReconnecting: (reconnecting) => patchRun(articleId, { reconnecting }),
      onSettled: (run) => patchRun(articleId, withServerRun(run)),
    });
    void reloadArticle(articleId).catch(() => undefined);
    return true;
  } catch (err) {
    const reason = reasonOf(err);
    if (received) patchRun(articleId, { status: "failed", error: reason });
    else setRun(articleId, before);
    const busy = err instanceof ApiError && err.status === CONFLICT;
    useToastStore.getState().addToast({ type: busy ? "info" : "error", message: reason });
    return false;
  }
}

function pendingAt(stage: StageKey): ArticleRun {
  return { ...EMPTY_RUN, stage, status: "pending" };
}

/** 글을 만들고 실행을 시작한다. 글을 만들지 못하면 이유를 던진다. */
export async function startArticle({ topic, ...options }: StartOptions): Promise<void> {
  const article = await dataOf(api.articles.create(topic, undefined, options.formatId));
  const { markArticlesChanged, setActiveArticle } = useArticleStore.getState();
  setActiveArticle(article);
  markArticlesChanged();
  await startRun(article.id, options);
}

/** 이미 있는 글을 처음부터 쓴다. */
export async function startRun(articleId: number, options: RunOptions): Promise<void> {
  await follow(
    articleId,
    "/pipeline/start/stream",
    {
      article_id: articleId,
      auto_gate_one: options.autoGateOne,
      format_id: options.formatId,
      length: options.length,
    },
    pendingAt("router"),
  );
}

export async function approveGate(articleId: number, runId: number): Promise<void> {
  await follow(articleId, `/pipeline/runs/${runId}/approve/stream`, undefined, {
    ...currentRun(articleId),
    status: "pending",
  });
}

/** 아웃라인을 요청대로 다시 짜고 검수로 돌아온다. */
export async function reviseOutline(
  articleId: number,
  runId: number,
  feedback: string,
): Promise<void> {
  await revise(articleId, runId, "outliner", { feedback });
}

/** 고른 섹션을 요청대로 고치고 다시 검증한 뒤 최종 검수로 돌아온다. 고르지 않으면 글 전체에서 고친다. */
export async function reviseContent(
  articleId: number,
  runId: number,
  feedback: string,
  sections: readonly number[],
): Promise<void> {
  // 본문이 바뀌면 앞서 확인한 것도 다시 봐야 한다.
  const key = checklistKey(runId);
  const checked = readSaved(key);
  save(key, []);
  const accepted = await revise(articleId, runId, "validator", { feedback, sections });
  if (!accepted) save(key, checked);
}

function revise(articleId: number, runId: number, stage: StageKey, body: object): Promise<boolean> {
  return follow(articleId, `/pipeline/runs/${runId}/reject-and-revise/stream`, body, {
    ...currentRun(articleId),
    stage,
    status: "pending",
  });
}

/** 실패했거나 멈춘 단계부터 이어 간다. 앞 단계의 결과는 그대로 쓴다. */
export async function retryRun(articleId: number, runId: number): Promise<void> {
  await follow(
    articleId,
    `/pipeline/runs/${runId}/retry/stream`,
    undefined,
    { ...currentRun(articleId), status: "pending", error: null, sectionProgress: null },
  );
}

/** 목록에서 고른 실행을 이어 간다. 진행 상황이 보이도록 그 글을 연다. */
export async function continueRun(articleId: number, runId: number): Promise<void> {
  await openArticle(articleId);
  // 앞서 끝낸 단계부터 보이도록 지난 기록을 먼저 되살린다.
  await restoreArticleRun(articleId).catch(() => undefined);
  await retryRun(articleId, runId);
}

export async function cancelRun(articleId: number, runId: number): Promise<boolean> {
  const { addToast } = useToastStore.getState();
  try {
    const res = await api.pipeline.cancel(runId);
    if (!res.success) throw new Error(res.error ?? "서버가 요청을 거부했습니다");
    if (currentRun(articleId).runId === runId) {
      usePipelineStore.getState().patchRun(articleId, { status: "cancelled" });
    }
    addToast({ type: "info", message: "생성을 취소했습니다" });
    return true;
  } catch (err) {
    addToast({ type: "error", message: `취소 실패: ${reasonOf(err)}` });
    return false;
  }
}

const REVALIDATION_STOPS: ReadonlySet<EventType> = new Set<EventType>([
  "stage_error",
  "pipeline_error",
  "pipeline_cancelled",
  "pipeline_interrupted",
]);

/** 본문은 그대로 두고 검증만 다시 돌린다. 끝나면 이전 실행 상태로 돌아온다. */
export async function revalidate(articleId: number): Promise<void> {
  const before = currentRun(articleId);
  const { addToast } = useToastStore.getState();
  let failure: string | null = null;
  const accepted = await follow(
    articleId,
    "/pipeline/validate-only/stream",
    { article_id: articleId },
    pendingAt("validator"),
    (event) => {
      if (REVALIDATION_STOPS.has(event.event_type)) {
        failure = event.message;
      } else if (event.event_type === "stage_complete") {
        void loadValidations(articleId);
      }
    },
  );
  if (!accepted) return;
  usePipelineStore.getState().setRun(articleId, before);
  addToast(
    failure === null
      ? { type: "success", message: "재검증 완료" }
      : { type: "error", message: `재검증을 마치지 못했습니다: ${failure}` },
  );
}
