import type { Loaded } from "../../hooks/use-loaded";
import type { ArticlePage } from "../../types/article";
import { ErrorState } from "./ErrorState";
import { LoadingSpinner } from "./LoadingSpinner";

/** 목록이 비어 보이는 까닭 — 읽는 중, 읽지 못함, 색인 중, 정말 0건 — 을 구분해 말한다. */
export function ArticleListNotice({
  list,
  searching,
  empty,
}: {
  list: Loaded<ArticlePage>;
  searching: boolean;
  empty: string;
}) {
  const { data, failure, reload } = list;
  if (failure !== null) {
    return <ErrorState message={`글 목록을 불러오지 못했습니다: ${failure}`} onRetry={reload} />;
  }
  if (!data) return <LoadingSpinner message="글 목록을 불러오는 중..." />;
  if (searching && data.indexing) {
    return <p className="list-note">검색 색인을 만드는 중입니다. 아직 나오지 않는 글이 있을 수 있습니다.</p>;
  }
  if (data.total === 0) return <p className="list-note">{empty}</p>;
  return null;
}
