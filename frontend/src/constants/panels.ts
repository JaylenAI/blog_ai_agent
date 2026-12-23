/** 사이드바에서 여는 창. 주소에도 이 이름으로 적힌다. */
export const SIDEBAR_PANELS = [
  "notifications",
  "dashboard",
  "runs",
  "librarians",
  "stages",
  "checks",
  "style-guide",
  "tistory",
  "health",
  "settings",
] as const;

export type SidebarPanel = (typeof SIDEBAR_PANELS)[number];

export function isSidebarPanel(name: string | null): name is SidebarPanel {
  return (SIDEBAR_PANELS as readonly (string | null)[]).includes(name);
}
