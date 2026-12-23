import { useCallback, useRef, type CSSProperties, type ReactNode } from "react";
import { LIST_HEAD_PX, LIST_ROW_PX, PAGE_SIZES, type PageSize } from "../../constants/lists";
import type { ListFrameSize } from "../../hooks/use-list-frame";
import type { Loaded } from "../../hooks/use-loaded";
import { choosePageSize } from "../../services/lists";
import { useListStore } from "../../stores/list-store";
import type { Page } from "../../types/article";
import { Pager } from "./Pager";

interface ListFrameProps {
  size: ListFrameSize;
  title: string;
  /** 제목 옆의 짧은 설명. */
  summary?: ReactNode;
  /** 제목 줄 오른쪽에 두는 것. */
  tools?: ReactNode;
  filters: ReactNode;
  list: Loaded<Page<unknown>>;
  page: number;
  /** 세는 말. 「편」 「건」. */
  unit: string;
  onPage: (page: number) => void;
  children: ReactNode;
}

/** 목록 화면의 틀. 위아래 줄은 그대로 있고 가운데 목록만 스크롤된다. */
export function ListFrame(props: ListFrameProps) {
  const { size, title, summary, tools, filters, list, page, unit, onPage, children } = props;
  const { frameRef, bodyRef, shape } = size;
  const body = useRef<HTMLDivElement | null>(null);
  const attachBody = useCallback(
    (element: HTMLDivElement | null) => {
      body.current = element;
      return bodyRef(element);
    },
    [bodyRef],
  );

  const goTo = (next: number) => {
    onPage(next);
    if (body.current) body.current.scrollTop = 0;
  };
  const heights = {
    "--list-row": `${LIST_ROW_PX[shape]}px`,
    "--list-head": `${LIST_HEAD_PX[shape]}px`,
  } as CSSProperties;

  return (
    <section ref={frameRef} className="list-view" data-shape={shape} style={heights} aria-label={title}>
      <header className="list-top">
        <h1 className="list-title">{title}</h1>
        <div className="list-summary">{summary}</div>
        {tools}
      </header>
      <div className="list-filters">{filters}</div>
      <div ref={attachBody} className="list-body" aria-busy={list.loading} data-stale={list.stale || undefined}>
        {children}
      </div>
      <footer className="list-foot">
        <Range data={list.data} unit={unit} />
        {list.data && (
          <Pager
            page={page}
            total={list.data.total}
            limit={list.data.limit}
            compact={shape === "cards"}
            onChange={goTo}
          />
        )}
        {shape === "table" && <PageSizeSelect />}
      </footer>
    </section>
  );
}

/** 전체 가운데 지금 보고 있는 자리. */
function Range({ data, unit }: { data: Page<unknown> | null; unit: string }) {
  if (!data || data.items.length === 0) return <span className="list-range" />;
  const from = (data.page - 1) * data.limit + 1;
  const to = from + data.items.length - 1;
  return (
    <span className="list-range" aria-live="polite">
      {data.total.toLocaleString()}
      {unit} 중 {from.toLocaleString()}–{to.toLocaleString()}
    </span>
  );
}

export function PageSizeSelect() {
  const pageSize = useListStore((s) => s.pageSize);
  return (
    <select
      className="input"
      aria-label="한 쪽에 보여 줄 수"
      value={pageSize}
      onChange={(e) => {
        const chosen = PAGE_SIZES.find(({ value }) => String(value) === e.target.value);
        if (chosen) choosePageSize(chosen.value satisfies PageSize);
      }}
    >
      {PAGE_SIZES.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}
