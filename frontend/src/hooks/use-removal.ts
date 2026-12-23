import { useState } from "react";
import { ARTICLE_STATUS } from "../constants/article-status";
import { requestRemoval } from "../services/removals";
import { removalOf, useRemovalStore } from "../stores/removal-store";
import type { ArticleListItem } from "../types/article";

const BEING_WRITTEN = "만들고 있는 글은 생성을 취소한 뒤 지울 수 있습니다";

/** 목록의 한 줄에서 글을 지우고 되돌린다. */
export function useRemoval(article: ArticleListItem) {
  const removal = useRemovalStore((s) => removalOf(s.removals, article));
  // 이 줄에서 눌렀으면 단추가 바뀌어도 초점이 이 줄에 남는다.
  const [touched, setTouched] = useState(false);
  const remove = () => {
    setTouched(true);
    requestRemoval(article);
  };
  /** 지금 지울 수 없으면 그 이유. */
  const blocked = ARTICLE_STATUS[article.status].tone === "active" ? BEING_WRITTEN : null;
  return { removal, touched, blocked, remove };
}
