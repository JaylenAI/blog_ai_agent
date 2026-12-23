import { api } from "../../api/client";
import { isGateKey, stageInfo } from "../../constants/pipeline-stages";
import { useArticleStore } from "../../stores/article-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useToastStore } from "../../stores/toast-store";
import type { EventType, PipelineEvent } from "../../types/pipeline";
import { runIdOf } from "./run-state";
import { loadValidations } from "./validations";

function articleName(articleId: number): string {
  return useArticleStore.getState().names[articleId] ?? `글 #${articleId}`;
}

export function isOpen(articleId: number): boolean {
  return useArticleStore.getState().activeArticle?.id === articleId;
}

/** 열어 둔 글의 본문을 서버에서 다시 읽는다. 그 사이 다른 글로 옮겼으면 버린다. */
export async function reloadContent(articleId: number): Promise<void> {
  if (!isOpen(articleId)) return;
  const content = await api.articles.getContent(articleId);
  if (content !== null && isOpen(articleId)) {
    useArticleStore.getState().setArticleContent(content);
  }
}

/** 이 이벤트가 오면 서버의 글 상태가 바뀌어 있다. 목록과 통계를 다시 읽는다. */
const STATUS_EVENTS: ReadonlySet<EventType> = new Set<EventType>([
  "stage_start",
  "gate_pending",
  "stage_error",
  "pipeline_complete",
  "pipeline_error",
  "pipeline_cancelled",
  "pipeline_interrupted",
]);

/** 이벤트가 화면 밖으로 내는 효과 — 검수 창, 알림, 본문 갱신. 상태 계산은 run-state 가 한다. */
export function applyRunEffects(articleId: number, event: PipelineEvent): void {
  const { addToast } = useToastStore.getState();
  const { addNotification } = useNotificationStore.getState();
  const name = articleName(articleId);
  const runId = runIdOf(event);
  const ref = { articleId, runId: runId ?? undefined };
  if (STATUS_EVENTS.has(event.event_type)) useArticleStore.getState().markArticlesChanged();

  switch (event.event_type) {
    case "stage_start":
      if (useArticleStore.getState().gateModal?.articleId === articleId) {
        useArticleStore.getState().closeGateModal();
      }
      return;
    case "stage_complete":
      // 검증하는 동안에도 다 쓴 본문을 읽을 수 있게 한다.
      if (event.stage === "generator") void reloadContent(articleId).catch(() => undefined);
      if (event.stage === "validator") void loadValidations(articleId);
      if (event.data?.obsidian_error) {
        addToast({
          type: "error",
          message: `「${name}」 Obsidian에 저장하지 못했습니다: ${String(event.data.obsidian_error)}`,
        });
      }
      return;
    case "gate_pending": {
      if (!isGateKey(event.stage) || runId === null) return;
      const gate = stageInfo(event.stage);
      if (event.stage === "gate_two") void reloadContent(articleId).catch(() => undefined);
      if (isOpen(articleId)) {
        useArticleStore.getState().openGateModal({ gate: event.stage, runId, articleId });
      } else {
        addToast({ type: "info", message: `「${name}」 ${gate.name} 검수를 기다립니다` });
      }
      addNotification({
        type: "gate",
        title: `${gate.name} 검수 대기`,
        message: name,
        ...ref,
      });
      return;
    }
    case "pipeline_interrupted":
      addToast({ type: "info", message: `「${name}」 ${event.message}` });
      addNotification({ type: "error", title: "생성 멈춤", message: `${name} — ${event.message}`, ...ref });
      return;
    case "pipeline_complete":
      addToast({ type: "success", message: `「${name}」 발행 준비가 끝났습니다` });
      addNotification({ type: "complete", title: "발행 준비 완료", message: name, ...ref });
      return;
    case "stage_error":
    case "pipeline_error":
      addToast({ type: "error", message: `「${name}」 생성이 멈췄습니다: ${event.message}` });
      addNotification({
        type: "error",
        title: "생성 실패",
        message: `${name} — ${event.message}`,
        ...ref,
      });
      return;
    default:
      return;
  }
}
