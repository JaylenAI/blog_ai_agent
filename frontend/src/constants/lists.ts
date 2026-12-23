import type { ArticleSort } from "../types/article";

/** 한 쪽에 보여 주는 수. fit 은 화면 높이에 들어가는 만큼이다. */
export type PageSize = "fit" | 50 | 100;

export const PAGE_SIZES: readonly { value: PageSize; label: string }[] = [
  { value: "fit", label: "화면 맞춤" },
  { value: 50, label: "50개씩" },
  { value: 100, label: "100개씩" },
];

/** 화면에 맞출 때 한 쪽의 최소 · 최대 수. 최대는 서버가 한 번에 주는 양과 같다. */
export const FIT_ROWS = { min: 5, max: 100 } as const;

/** 목록 폭(px)이 이보다 좁으면 표 대신 두 줄짜리 목록으로 그린다. */
export const TABLE_MIN_WIDTH = 680;

export type ListShape = "table" | "cards";

/** 줄과 머리 줄의 높이(px). 스타일은 이 값을 변수로 받아 쓴다. */
export const LIST_ROW_PX: Readonly<Record<ListShape, number>> = { table: 44, cards: 72 };
export const LIST_HEAD_PX: Readonly<Record<ListShape, number>> = { table: 36, cards: 0 };

/** 도는 실행이 목록에 있으면 이만큼마다 다시 읽는다. */
export const RUN_REFRESH_MS = 3_000;

/** 쪽 번호를 한 번에 몇 개까지 보여 주는지. */
export const PAGE_NUMBERS = 7;

/** 서버가 받는 가장 큰 쪽 번호와 가장 긴 검색어. */
export const MAX_PAGE = 1_000_000;
export const MAX_QUERY_CHARS = 200;

export const ARTICLE_SORTS: readonly { value: ArticleSort; label: string }[] = [
  { value: "relevance", label: "관련순" },
  { value: "newest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
  { value: "longest", label: "긴 글순" },
  { value: "name", label: "이름순" },
];

/** 따로 고르지 않았을 때의 정렬. 찾는 중에는 제목에 검색어가 있는 글을 앞에 둔다. */
export function defaultSort(q: string): ArticleSort {
  return q === "" ? "newest" : "relevance";
}
