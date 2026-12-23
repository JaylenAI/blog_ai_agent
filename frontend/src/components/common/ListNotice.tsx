import type { ReactNode } from "react";
import type { Loaded } from "../../hooks/use-loaded";
import { ErrorState } from "./ErrorState";
import { LoadingSpinner } from "./LoadingSpinner";

interface ListNoticeProps {
  list: Loaded<{ total: number }>;
  /** 「글 목록을」 처럼 조사까지 붙인 이름. */
  what: string;
  /** 정말로 하나도 없을 때 보여 주는 것. */
  empty: ReactNode;
}

/** 목록이 비어 보이는 까닭 — 읽는 중, 읽지 못함, 정말 0건 — 을 구분해 말한다. */
export function ListNotice({ list, what, empty }: ListNoticeProps) {
  const { data, failure, reload } = list;
  if (failure !== null) {
    return <ErrorState message={`${what} 불러오지 못했습니다: ${failure}`} onRetry={reload} />;
  }
  if (!data) return <LoadingSpinner message={`${what} 불러오는 중...`} />;
  return data.total === 0 ? <div className="list-note">{empty}</div> : null;
}
