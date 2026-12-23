import { api } from "../api/client";
import { reasonOf } from "../api/errors";
import { ARTICLE_STATUS } from "../constants/article-status";
import { articleTitle, useArticleStore } from "../stores/article-store";
import { useToastStore } from "../stores/toast-store";
import { useUIStore } from "../stores/ui-store";
import type { Article, ArticleStatus } from "../types/article";
import { forgetDraft } from "./drafts";

export function toastError(what: string, err: unknown): void {
  useToastStore.getState().addToast({ type: "error", message: `${what}: ${reasonOf(err)}` });
}

/** 제목 · 분량 · 상태를 서버에서 다시 읽어 화면에 반영한다. */
export async function reloadArticle(articleId: number): Promise<void> {
  const res = await api.articles.get(articleId);
  if (res.success && res.data) useArticleStore.getState().updateArticle(res.data);
}

/** 글을 본문 자리에 연다. null 이면 새 글을 시작하는 화면이다. */
export function showArticle(article: Article | null): void {
  useArticleStore.getState().setActiveArticle(article);
  useUIStore.getState().closeDrawer();
}

/** 글을 읽어 와서 연다. 그 사이 다른 글을 열었으면 버린다. 읽지 못한 이유는 onFail 이 받는다. */
async function fetchAndShow(articleId: number, onFail: (err: unknown) => void): Promise<void> {
  const { setOpening } = useArticleStore.getState();
  const superseded = () => useArticleStore.getState().opening?.id !== articleId;
  setOpening({ id: articleId, failure: null });
  try {
    const res = await api.articles.get(articleId);
    if (superseded()) return;
    if (!res.data) throw new Error(res.error ?? "글을 찾을 수 없습니다");
    showArticle(res.data);
  } catch (err) {
    if (!superseded()) onFail(err);
  }
}

/** 번호만 아는 글을 연다. 목록에 보이지 않는 글도 열 수 있다. */
export function openArticle(articleId: number): Promise<void> {
  return fetchAndShow(articleId, (err) => {
    useArticleStore.getState().setOpening(null);
    toastError("글을 열지 못했습니다", err);
  });
}

/** 주소에 적힌 글을 연다. 열지 못하면 다른 글을 보여 주지 않고 그 자리에 이유를 남긴다. */
export function openAddressedArticle(articleId: number): Promise<void> {
  return fetchAndShow(articleId, (err) => {
    const { setActiveArticle, setOpening } = useArticleStore.getState();
    setActiveArticle(null);
    setOpening({ id: articleId, failure: reasonOf(err) });
  });
}

/** 글을 서버에서 지운다. 지웠으면 true. */
export async function deleteArticle(article: Article): Promise<boolean> {
  const name = articleTitle(article);
  try {
    const res = await api.articles.delete(article.id);
    if (!res.success) throw new Error(res.error ?? "서버가 요청을 거부했습니다");
  } catch (err) {
    toastError(`「${name}」 글을 지우지 못했습니다`, err);
    return false;
  }
  forgetDraft(article.id);
  useUIStore.getState().discardEditDraft(article.id);
  const { activeArticle, setActiveArticle, markArticlesChanged } = useArticleStore.getState();
  if (activeArticle?.id === article.id) setActiveArticle(null);
  markArticlesChanged();
  return true;
}

/** 태그를 통째로 바꾼다. 서버가 받지 않으면 이유를 던진다. */
export async function saveTags(articleId: number, tags: readonly string[]): Promise<Article> {
  const { data, error } = await api.articles.update(articleId, { tags });
  if (!data) throw new Error(error ?? "서버가 요청을 거부했습니다");
  useArticleStore.getState().updateArticle(data);
  return data;
}

export async function changeStatus(article: Article, status: ArticleStatus): Promise<void> {
  try {
    const res = await api.articles.update(article.id, { status });
    if (!res.data) throw new Error(res.error ?? "서버가 요청을 거부했습니다");
    useArticleStore.getState().updateArticle(res.data);
    useToastStore.getState().addToast({
      type: "success",
      message: `상태를 「${ARTICLE_STATUS[status].label}」(으)로 바꿨습니다`,
    });
  } catch (err) {
    toastError("상태를 바꾸지 못했습니다", err);
  }
}
