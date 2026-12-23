import { api } from "../../api/client";
import { useArticleStore } from "../../stores/article-store";
import { useToastStore } from "../../stores/toast-store";
import type { ApiResponse, Article } from "../../types/article";
import type { PublicationResult } from "../../types/publish";

/** 블로그에 올린 주소를 적고 발행 완료로 바꾼다. 서버가 받지 않으면 이유를 던진다. */
export async function recordPublication(articleId: number, url: string): Promise<Article> {
  return apply(await api.articles.recordPublication(articleId, url), "발행 완료로 적었습니다");
}

/** 적어 둔 주소를 지우고 발행 준비 완료로 되돌린다. */
export async function clearPublication(articleId: number): Promise<Article> {
  return apply(await api.articles.clearPublication(articleId), "발행 기록을 지웠습니다");
}

function apply({ data, error }: ApiResponse<PublicationResult>, message: string): Article {
  if (!data) throw new Error(error ?? "서버가 요청을 거부했습니다");
  useArticleStore.getState().updateArticle(data.article);
  const { addToast } = useToastStore.getState();
  addToast({ type: "success", message });
  if (data.obsidian_error) {
    addToast({
      type: "error",
      message: `Obsidian 노트의 상태는 바꾸지 못했습니다: ${data.obsidian_error}`,
    });
  }
  return data.article;
}
