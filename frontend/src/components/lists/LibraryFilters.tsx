import { useState } from "react";
import { ARTICLE_STATUS_GROUPS } from "../../constants/article-status";
import { ARTICLE_SORTS, defaultSort, type ListShape } from "../../constants/lists";
import { useSearchText } from "../../hooks/use-search-text";
import { EMPTY_LIBRARY_FILTER, useListStore } from "../../stores/list-store";
import type { ArticleSort, ArticleStats } from "../../types/article";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { Presence } from "../common/Presence";
import { PageSizeSelect } from "./ListFrame";
import { StatusChips } from "./StatusChips";

interface LibraryFiltersProps {
  shape: ListShape;
  stats: ArticleStats | null;
  /** 지금 조건에 맞는 글 수. */
  found: number | undefined;
}

function searchLibrary(q: string): void {
  const { library, filterLibrary } = useListStore.getState();
  // 관련순은 검색어가 있을 때만 뜻이 있다.
  filterLibrary({ q, sort: q === "" && library.sort === "relevance" ? null : library.sort });
}

/** 검색 · 상태 · 정렬. 좁은 화면에서는 검색만 남기고 나머지는 아래에서 올라오는 창에 둔다. */
export function LibraryFilters({ shape, stats, found }: LibraryFiltersProps) {
  const filter = useListStore((s) => s.library);
  const filterLibrary = useListStore((s) => s.filterLibrary);
  const search = useSearchText(filter.q, searchLibrary);
  const [sheetOpen, setSheetOpen] = useState(false);

  const status = (
    <StatusChips
      chips={ARTICLE_STATUS_GROUPS.map(({ id, label, statuses }) => ({
        id,
        label,
        count: stats ? statuses.reduce((sum, one) => sum + stats.by_status[one], 0) : undefined,
      }))}
      total={stats?.total}
      chosen={filter.groups}
      onChange={(groups) => filterLibrary({ groups })}
    />
  );
  const refined = filter.groups.length + (filter.sort === null ? 0 : 1);

  return (
    <>
      <label className="list-search">
        <Icons.Search s={14} />
        <input {...search.inputProps} placeholder="제목과 본문 검색" aria-label="글 검색" />
      </label>
      {shape === "table" ? (
        <>
          <SortSelect />
          {status}
        </>
      ) : (
        <Button onClick={() => setSheetOpen(true)}>
          거르기
          {refined > 0 && <span className="chip-count">{refined}</span>}
        </Button>
      )}
      <Presence>
        {sheetOpen && (
          <Dialog size="sm" onClose={() => setSheetOpen(false)}>
            <DialogHeader>거르기</DialogHeader>
            <div className="dialog-body filter-sheet">
              <h3>상태</h3>
              {status}
              <h3>정렬</h3>
              <SortSelect />
              <h3>한 쪽에 보여 줄 수</h3>
              <PageSizeSelect />
            </div>
            <div className="dialog-foot">
              <Button
                disabled={refined === 0}
                onClick={() => filterLibrary({ ...EMPTY_LIBRARY_FILTER, q: filter.q })}
              >
                처음대로
              </Button>
              <Button tone="primary" onClick={() => setSheetOpen(false)}>
                {found === undefined ? "보기" : `${found.toLocaleString()}편 보기`}
              </Button>
            </div>
          </Dialog>
        )}
      </Presence>
    </>
  );
}

function SortSelect() {
  const { q, sort } = useListStore((s) => s.library);
  const filterLibrary = useListStore((s) => s.filterLibrary);
  const usual = defaultSort(q);
  return (
    <select
      className="input"
      aria-label="정렬"
      value={sort ?? usual}
      onChange={(e) => {
        const chosen = e.target.value as ArticleSort;
        filterLibrary({ sort: chosen === usual ? null : chosen });
      }}
    >
      {ARTICLE_SORTS.filter(({ value }) => value !== "relevance" || q !== "").map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}
