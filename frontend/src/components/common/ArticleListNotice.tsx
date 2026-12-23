import type { ReactNode } from "react";
import type { Loaded } from "../../hooks/use-loaded";
import type { ArticlePage } from "../../types/article";
import { ListNotice } from "./ListNotice";

interface ArticleListNoticeProps {
  list: Loaded<ArticlePage>;
  searching: boolean;
  empty: ReactNode;
}

/** 글 목록이 비어 보이는 까닭. 서버가 색인을 만드는 중이면 0건이라고 말하지 않는다. */
export function ArticleListNotice({ list, searching, empty }: ArticleListNoticeProps) {
  if (list.failure === null && searching && list.data?.indexing) {
    return <p className="list-note">검색 색인을 만드는 중입니다. 아직 나오지 않는 글이 있을 수 있습니다.</p>;
  }
  return <ListNotice list={list} what="글 목록을" empty={empty} />;
}
