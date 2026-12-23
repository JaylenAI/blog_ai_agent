import { reasonOf } from "../api/errors";
import { useArticleStore } from "../stores/article-store";
import { useProfileStore } from "../stores/profile-store";
import { useToastStore } from "../stores/toast-store";
import { useUIStore } from "../stores/ui-store";
import { followAddress, isFreshVisit } from "./address";
import { openArticle } from "./article-actions";
import { watchLayout } from "./layout-mode";
import { recallPageSize } from "./lists";
import { announceStoppedRuns, openWaitingGate, restoreActiveRuns } from "./pipeline/restore";
import { watchTheme } from "./theme";

function warn(what: string): (err: unknown) => void {
  return (err) =>
    useToastStore.getState().addToast({ type: "error", message: `${what}: ${reasonOf(err)}` });
}

/**
 * 돌고 있거나 검수를 기다리는 실행을 되살린다.
 * 처음 온 방문이면 가장 최근 글을 열고, 새로고침이면 열어 두었던 것을 그대로 둔다.
 */
async function resumeWork(fresh: boolean, opened: Promise<void>): Promise<void> {
  const [runs] = await Promise.all([restoreActiveRuns(), opened]);
  const { view, activeArticle, opening } = useArticleStore.getState();
  const latest = runs[0];
  if (fresh && latest && view === "write" && !activeArticle && !opening) await openArticle(latest.article_id);

  const articleId = useArticleStore.getState().activeArticle?.id;
  if (articleId !== undefined && useUIStore.getState().sidebarPanel === null) {
    openWaitingGate(articleId);
  }
}

/** 지난번에 쓰다 멈춘 글이 있다고 말한다. 새로고침할 때마다 말하지는 않는다. */
async function recallStopped(fresh: boolean): Promise<void> {
  const count = await announceStoppedRuns();
  if (!fresh || count === 0) return;
  useToastStore.getState().addToast({
    type: "info",
    message: `쓰다가 멈춘 글이 ${count}편 있습니다. 「알림」에서 열어 이어서 할 수 있습니다`,
  });
}

/** 화면을 그리기 전에 한 번 부른다. */
export function startApp(): void {
  watchTheme();
  watchLayout();
  recallPageSize();
  const fresh = isFreshVisit();
  resumeWork(fresh, followAddress()).catch(warn("진행 상황을 불러오지 못했습니다"));
  recallStopped(fresh).catch(warn("멈춘 글을 확인하지 못했습니다"));
  useProfileStore.getState().load().catch(warn("프로필을 불러오지 못했습니다"));
}
