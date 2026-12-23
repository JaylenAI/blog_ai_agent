import { api } from "../api/client";
import { useArticleStore } from "../stores/article-store";
import { useToastStore } from "../stores/toast-store";
import type { BatchUpdateRequest } from "../types/settings";
import { toastError } from "./article-actions";

/** 여러 글을 한꺼번에 고친다. 고치지 못한 글이 있으면 몇 편이 왜 그런지 알린다. */
export async function editArticles(request: BatchUpdateRequest): Promise<boolean> {
  try {
    const { data } = await api.settings.batchUpdate(request);
    const left = [
      [data?.not_found.length ?? 0, "이미 지워져 고치지 못했습니다"],
      [data?.being_written.length ?? 0, "만들고 있거나 검수를 기다려 고치지 않았습니다"],
    ] as const;
    const reasons = left.filter(([count]) => count > 0).map(([count, why]) => `${count}편은 ${why}`);
    useToastStore.getState().addToast({
      type: reasons.length > 0 ? "info" : "success",
      message: [`글 ${data?.updated ?? 0}편을 고쳤습니다`, ...reasons].join(". "),
    });
  } catch (err) {
    toastError("고치지 못했습니다", err);
    return false;
  }
  useArticleStore.getState().markArticlesChanged();
  return true;
}
