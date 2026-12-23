import { isSidebarPanel, type SidebarPanel } from "../constants/panels";

/** 주소에 적는 것 — 지금 무엇을 열어 두었는지. */
export interface Place {
  articleId: number | null;
  panel: SidebarPanel | null;
}

export function parsePlace(search: string): Place {
  const params = new URLSearchParams(search);
  const articleId = Number(params.get("article"));
  const panel = params.get("panel");
  return {
    articleId: Number.isSafeInteger(articleId) && articleId > 0 ? articleId : null,
    panel: isSidebarPanel(panel) ? panel : null,
  };
}

/** 같은 곳은 늘 같은 글자로 적는다. 그래야 옮겼는지를 글자로 비교할 수 있다. */
export function formatPlace({ articleId, panel }: Place): string {
  const params = new URLSearchParams();
  if (articleId !== null) params.set("article", String(articleId));
  if (panel !== null) params.set("panel", panel);
  const search = params.toString();
  return search && `?${search}`;
}
