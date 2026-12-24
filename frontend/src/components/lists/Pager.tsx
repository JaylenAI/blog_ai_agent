import { PAGE_NUMBERS } from "../../constants/lists";
import { Button } from "../common/Button";

interface PagerProps {
  page: number;
  total: number;
  limit: number;
  /** 자리가 좁으면 번호 대신 지금 쪽만 보여 준다. */
  compact?: boolean;
  onChange: (page: number) => void;
}

/** 쪽이 많으면 지금 쪽을 가운데 둔 번호만 보여 준다. */
function pagesAround(page: number, last: number): number[] {
  const size = Math.min(PAGE_NUMBERS, last);
  const first = Math.max(1, Math.min(page - Math.floor(size / 2), last - size + 1));
  return Array.from({ length: size }, (_, i) => first + i);
}

export function Pager({ page, total, limit, compact = false, onChange }: PagerProps) {
  const last = Math.max(1, Math.ceil(total / limit));
  if (last === 1) return null;

  const step = (label: string, mark: string, to: number, disabled: boolean, className?: string) => (
    <Button
      className={className}
      tone="ghost"
      size="sm"
      disabled={disabled}
      onClick={() => onChange(to)}
      aria-label={label}
    >
      {mark}
    </Button>
  );

  return (
    <nav className="pager" aria-label="쪽 이동">
      {!compact && step("첫 쪽", "«", 1, page <= 1, "pager-edge")}
      {step("이전 쪽", "‹", page - 1, page <= 1)}
      {compact ? (
        <span className="pager-now" aria-current="page">
          {page.toLocaleString()} / {last.toLocaleString()}
        </span>
      ) : (
        pagesAround(page, last).map((n) => (
          <Button
            key={n}
            tone="ghost"
            size="sm"
            aria-current={n === page ? "page" : undefined}
            aria-label={`${n}쪽`}
            onClick={() => onChange(n)}
          >
            {n.toLocaleString()}
          </Button>
        ))
      )}
      {step("다음 쪽", "›", page + 1, page >= last)}
      {!compact && step("마지막 쪽", "»", last, page >= last, "pager-edge")}
    </nav>
  );
}
