import { useState, type ReactNode } from "react";
import { ARTICLE_STATUS_GROUPS } from "../../../constants/article-status";
import { statusesOf } from "../../../constants/status";
import { ARTICLE_LIST } from "../../../constants/ui";
import { useArticleList } from "../../../hooks/use-article-list";
import { showArticle } from "../../../services/article-actions";
import { openLibrary } from "../../../services/lists";
import { useArticleStore } from "../../../stores/article-store";
import type { Article } from "../../../types/article";
import { ArticleListNotice } from "../../common/ArticleListNotice";
import { Button } from "../../common/Button";
import { ArticleRow } from "./ArticleRow";
import { SbRow } from "./SbRow";

interface ArticleGroupProps {
  label: string;
  icon: ReactNode;
  /** 이 묶음에 담는 상태 묶음의 id. */
  groups: readonly string[];
  query: string;
  defaultOpen: boolean;
  onDelete: (article: Article) => void;
}

/** 사이드바의 글 묶음 하나. 최근 글 몇 편과 전체 수를 보여 준다. */
export function ArticleGroup({ label, icon, groups, query, defaultOpen, onDelete }: ArticleGroupProps) {
  const [open, setOpen] = useState(defaultOpen);
  const activeId = useArticleStore((s) => s.activeArticle?.id);
  const list = useArticleList({
    q: query,
    status: statusesOf(ARTICLE_STATUS_GROUPS, groups),
    limit: ARTICLE_LIST.SIDEBAR_LIMIT,
  });

  const searching = query !== "";
  // 검색하는 동안에는 접어 둔 묶음의 결과도 보여야 한다.
  const expanded = open || (searching && (list.data?.total ?? 0) > 0);
  const items = list.data?.items ?? [];
  const rest = (list.data?.total ?? 0) - items.length;

  return (
    <>
      <SbRow
        indent={1}
        icon={icon}
        label={label}
        count={list.data?.total}
        expanded={expanded}
        onClick={() => setOpen(!expanded)}
      />
      {expanded && (
        <div className="article-group" aria-busy={list.loading}>
          <ArticleListNotice
            list={list}
            searching={searching}
            empty={searching ? "찾은 글이 없습니다" : "아직 글이 없습니다"}
          />
          {items.map((article) => (
            <ArticleRow
              key={article.id}
              article={article}
              query={query}
              active={article.id === activeId}
              onOpen={() => showArticle(article)}
              onDelete={() => onDelete(article)}
            />
          ))}
          {rest > 0 && (
            <Button
              tone="link"
              className="article-group-more"
              onClick={() => openLibrary({ q: query, groups })}
            >
              {rest.toLocaleString()}편 더 보기
            </Button>
          )}
        </div>
      )}
    </>
  );
}
