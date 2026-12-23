import { useCallback, useState } from "react";
import { ARTICLE_STATUS_GROUPS } from "../../constants/article-status";
import { defaultSort } from "../../constants/lists";
import { statusesOf } from "../../constants/status";
import { LIST_VIEWS } from "../../constants/views";
import { useArticleList, useArticleStats } from "../../hooks/use-article-list";
import { useListFrame, useSteadyPage } from "../../hooks/use-list-frame";
import { showArticle } from "../../services/article-actions";
import { EMPTY_LIBRARY_FILTER, useListStore } from "../../stores/list-store";
import type { Article } from "../../types/article";
import { ArticleListNotice } from "../common/ArticleListNotice";
import { DeleteArticleDialog } from "../common/DeleteArticleDialog";
import { ArticleTable } from "./ArticleTable";
import { BulkEditDialog } from "./BulkEditDialog";
import { LibraryFilters } from "./LibraryFilters";
import { ListFrame } from "./ListFrame";

const NOTHING: ReadonlySet<number> = new Set();

/** 지금까지 만든 모든 글. 찾고, 거르고, 여러 편을 한꺼번에 고친다. */
export function LibraryView() {
  const size = useListFrame();
  const filter = useListStore((s) => s.library);
  const filterLibrary = useListStore((s) => s.filterLibrary);
  const { q, groups, page } = filter;
  const list = useArticleList(
    size.limit === null
      ? null
      : {
          q,
          status: statusesOf(ARTICLE_STATUS_GROUPS, groups),
          sort: filter.sort ?? defaultSort(q),
          page,
          limit: size.limit,
        },
  );
  const goTo = useCallback((next: number) => filterLibrary({ page: next }), [filterLibrary]);
  useSteadyPage(list, { page, limit: size.limit, onPage: goTo });

  const stats = useArticleStats(q);
  // 고른 글은 쪽을 넘기거나 다시 찾아도 그대로 남는다.
  const [selected, setSelected] = useState(NOTHING);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState<Article | null>(null);

  const select = (articleIds: readonly number[], on: boolean) => {
    const next = new Set(selected);
    for (const id of articleIds) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  };

  const refined = q !== "" || groups.length > 0;
  return (
    <ListFrame
      size={size}
      title={LIST_VIEWS.library}
      summary={
        stats.failure === null ? (
          stats.data && `모두 ${stats.data.total_words.toLocaleString()}자`
        ) : (
          <span role="alert">
            통계를 불러오지 못했습니다: {stats.failure}{" "}
            <button type="button" className="link-btn" onClick={stats.reload}>
              다시 시도
            </button>
          </span>
        )
      }
      tools={
        selected.size > 0 && (
          <div className="list-selection">
            <button type="button" className="btn primary" onClick={() => setEditing(true)}>
              {selected.size.toLocaleString()}편 고치기
            </button>
            <button type="button" className="btn subtle" onClick={() => setSelected(NOTHING)}>
              선택 해제
            </button>
          </div>
        )
      }
      filters={<LibraryFilters shape={size.shape} stats={stats.data} found={list.data?.total} />}
      list={list}
      page={page}
      unit="편"
      onPage={goTo}
    >
      <ArticleListNotice
        list={list}
        searching={q !== ""}
        empty={
          refined ? (
            <>
              <p>조건에 맞는 글이 없습니다</p>
              <button
                type="button"
                className="btn subtle"
                onClick={() => filterLibrary(EMPTY_LIBRARY_FILTER)}
              >
                조건 지우기
              </button>
            </>
          ) : (
            <>
              <p>아직 만든 글이 없습니다</p>
              <button type="button" className="btn primary" onClick={() => showArticle(null)}>
                새 글 만들기
              </button>
            </>
          )
        }
      />
      {list.data && list.data.items.length > 0 && (
        <ArticleTable
          articles={list.data.items}
          query={q}
          selected={selected}
          onSelect={select}
          onDelete={setDeleting}
        />
      )}
      <DeleteArticleDialog article={deleting} onClose={() => setDeleting(null)} />
      {editing && (
        <BulkEditDialog
          articleIds={[...selected]}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            setSelected(NOTHING);
          }}
        />
      )}
    </ListFrame>
  );
}
