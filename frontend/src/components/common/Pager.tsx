import { ARTICLE_LIST } from "../../constants/ui";

interface PagerProps {
  page: number;
  total: number;
  limit: number;
  onChange: (page: number) => void;
}

/** 쪽이 많으면 지금 쪽을 가운데 둔 번호만 보여 준다. */
function pagesAround(page: number, last: number): number[] {
  const size = Math.min(ARTICLE_LIST.PAGE_NUMBERS, last);
  const first = Math.max(1, Math.min(page - Math.floor(size / 2), last - size + 1));
  return Array.from({ length: size }, (_, i) => first + i);
}

export function Pager({ page, total, limit, onChange }: PagerProps) {
  const last = Math.max(1, Math.ceil(total / limit));
  if (last === 1) return null;

  return (
    <nav className="pager" aria-label="쪽 이동">
      <button
        className="pager-btn"
        disabled={page <= 1}
        onClick={() => onChange(1)}
        aria-label="첫 쪽"
      >
        «
      </button>
      <button
        className="pager-btn"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="이전 쪽"
      >
        ‹
      </button>
      {pagesAround(page, last).map((n) => (
        <button
          key={n}
          className="pager-btn"
          aria-current={n === page ? "page" : undefined}
          aria-label={`${n}쪽`}
          onClick={() => onChange(n)}
        >
          {n.toLocaleString()}
        </button>
      ))}
      <button
        className="pager-btn"
        disabled={page >= last}
        onClick={() => onChange(page + 1)}
        aria-label="다음 쪽"
      >
        ›
      </button>
      <button
        className="pager-btn"
        disabled={page >= last}
        onClick={() => onChange(last)}
        aria-label="마지막 쪽"
      >
        »
      </button>
    </nav>
  );
}
