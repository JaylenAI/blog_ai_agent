import { api } from "../api/client";
import { dataOf } from "../api/response";
import { useArticleStore } from "../stores/article-store";
import { useToastStore } from "../stores/toast-store";
import { reloadArticle, toastError } from "./article-actions";
import { loadValidations } from "./pipeline/validations";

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

/**
 * 고친 본문을 저장하고 그 본문의 지문을 준다. 저장하지 못하면 이유를 던진다.
 * 앞서 받은 지문을 continues 로 넘기면 한 번의 편집으로 보고 버전을 또 남기지 않는다.
 */
export async function saveContent(
  articleId: number,
  content: string,
  continues: string,
): Promise<string> {
  const { revision } = await dataOf(api.articles.updateContent(articleId, content, continues));
  if (isOpen(articleId)) useArticleStore.getState().setArticleContent(content);
  settle(articleId);
  return revision;
}

/** 본문을 앞서 남겨 둔 버전으로 되돌린다. 지금 본문도 버전으로 남는다. 되돌렸으면 true. */
export async function restoreVersion(articleId: number, versionId: string): Promise<boolean> {
  try {
    await dataOf(api.articles.restoreVersion(articleId, versionId));
  } catch (err) {
    toastError("되돌리지 못했습니다", err);
    return false;
  }
  useToastStore.getState().addToast({ type: "success", message: "이전 본문으로 되돌렸습니다" });
  settle(articleId);
  await reloadContent(articleId).catch((err: unknown) =>
    toastError("되돌렸지만 본문을 다시 읽지 못했습니다", err),
  );
  return true;
}

/** 바뀐 분량과 버전 목록, 옛것이 된 검증 결과를 화면에 반영한다. */
function settle(articleId: number): void {
  // 이미 저장은 끝났다. 분량을 다시 읽지 못해도 다음에 글을 열 때 맞춰진다.
  void reloadArticle(articleId).catch(() => undefined);
  void loadValidations(articleId);
}
