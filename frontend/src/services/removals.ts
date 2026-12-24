import { REMOVAL_DELAY_MS } from "../constants/ui";
import { useArticleStore } from "../stores/article-store";
import { useRemovalStore, type Removal } from "../stores/removal-store";
import type { Article } from "../types/article";
import { deleteArticle } from "./article-actions";

const timers = new Map<number, ReturnType<typeof setTimeout>>();

function stop(articleId: number): void {
  clearTimeout(timers.get(articleId));
  timers.delete(articleId);
}

function countDown(removal: Removal): void {
  const { id } = removal.article;
  stop(id);
  useRemovalStore.getState().put({ ...removal, phase: "waiting" });
  timers.set(
    id,
    setTimeout(() => void finish(removal), REMOVAL_DELAY_MS),
  );
}

/** 이제 정말 지운다. 지우지 못하면 되돌린다. 지웠으면 목록이 다시 읽어 줄을 뺀다. */
async function finish(removal: Removal): Promise<void> {
  stop(removal.article.id);
  useRemovalStore.getState().put({ ...removal, phase: "gone" });
  if (!(await deleteArticle(removal.article))) undoRemoval(removal);
}

/** 글을 곧 지운다. 그때까지는 되돌릴 수 있고, 창을 닫으면 지우지 않는다. */
export function requestRemoval(article: Article): void {
  const { activeArticle, setActiveArticle } = useArticleStore.getState();
  const wasOpen = activeArticle?.id === article.id;
  if (wasOpen) setActiveArticle(null);
  countDown({ article, phase: "waiting", wasOpen });
}

export function undoRemoval({ article, wasOpen }: Removal): void {
  stop(article.id);
  useRemovalStore.getState().drop(article.id);
  const { activeArticle, view, setActiveArticle } = useArticleStore.getState();
  if (wasOpen && activeArticle === null && view === "write") setActiveArticle(article);
}

/** 되돌릴지 살피는 동안에는 시간을 재지 않는다. */
export function holdRemoval(removal: Removal, held: boolean): void {
  if (!held) return countDown(removal);
  stop(removal.article.id);
  useRemovalStore.getState().put({ ...removal, phase: "held" });
}
