import { ARTICLE_STATUS_GROUPS } from "../constants/article-status";
import { ARTICLE_SORTS, MAX_PAGE, MAX_QUERY_CHARS } from "../constants/lists";
import { isSidebarPanel, type SidebarPanel } from "../constants/panels";
import { RUN_STATUS_GROUPS } from "../constants/run-status";
import type { LibraryFilter, RunFilter } from "../stores/list-store";

/** 주소에 적는 것 — 지금 무엇을 열어 두었는지. */
export type Place = { panel: SidebarPanel | null } & (
  | { view: "write"; articleId: number | null }
  | { view: "library"; filter: LibraryFilter }
  | { view: "runs"; filter: RunFilter }
);

/** 글 하나. null 이면 새 글을 시작하는 화면이다. */
export function articlePlace(articleId: number | null): Place {
  return { view: "write", articleId, panel: null };
}

function positive(value: string | null, max = Number.MAX_SAFE_INTEGER): number | null {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= max ? number : null;
}

function readRunFilter(params: URLSearchParams, groups: readonly { id: string }[]): RunFilter {
  const chosen = params.getAll("status");
  return {
    groups: groups.map(({ id }) => id).filter((id) => chosen.includes(id)),
    page: positive(params.get("page"), MAX_PAGE) ?? 1,
  };
}

/** 모르는 값은 버린다. */
export function parsePlace(search: string): Place {
  const params = new URLSearchParams(search);
  const panelName = params.get("panel");
  const panel = isSidebarPanel(panelName) ? panelName : null;

  switch (params.get("view")) {
    case "library": {
      const sort = params.get("sort");
      return {
        panel,
        view: "library",
        filter: {
          ...readRunFilter(params, ARTICLE_STATUS_GROUPS),
          q: (params.get("q") ?? "").trim().slice(0, MAX_QUERY_CHARS),
          sort: ARTICLE_SORTS.find(({ value }) => value === sort)?.value ?? null,
        },
      };
    }
    case "runs":
      return { panel, view: "runs", filter: readRunFilter(params, RUN_STATUS_GROUPS) };
    default:
      return { panel, view: "write", articleId: positive(params.get("article")) };
  }
}

/** 같은 곳은 늘 같은 글자로 적는다. 그래야 옮겼는지를 글자로 비교할 수 있다. */
export function formatPlace(place: Place): string {
  const params = new URLSearchParams();
  if (place.view === "write") {
    if (place.articleId !== null) params.set("article", String(place.articleId));
  } else {
    params.set("view", place.view);
    if (place.view === "library") {
      if (place.filter.q) params.set("q", place.filter.q);
      if (place.filter.sort) params.set("sort", place.filter.sort);
    }
    for (const id of place.filter.groups) params.append("status", id);
    if (place.filter.page > 1) params.set("page", String(place.filter.page));
  }
  if (place.panel !== null) params.set("panel", place.panel);
  const search = params.toString();
  return search && `?${search}`;
}

/** 같은 목록에서 조건만 바꾼 것인지. 이럴 때는 방문 기록을 쌓지 않는다. */
export function isRefinement(from: Place, to: Place): boolean {
  return to.view !== "write" && from.view === to.view && from.panel === to.panel;
}
