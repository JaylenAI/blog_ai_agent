/** 상태의 성격. 색은 CSS 가 `data-tone` 을 보고 고른다. */
export type StatusTone = "draft" | "active" | "review" | "ready" | "done" | "failed";

export interface StatusDisplay {
  label: string;
  tone: StatusTone;
}

/** 목록에서 함께 거르는 상태 묶음. id 는 주소에 적힌다. */
export interface StatusGroup<Status extends string> {
  id: string;
  label: string;
  statuses: readonly Status[];
}

/** 고른 묶음에 든 상태. 아무것도 고르지 않았으면 비어 있고, 모든 상태를 뜻한다. */
export function statusesOf<Status extends string>(
  groups: readonly StatusGroup<Status>[],
  chosen: readonly string[],
): Status[] {
  return groups.filter(({ id }) => chosen.includes(id)).flatMap(({ statuses }) => statuses);
}
