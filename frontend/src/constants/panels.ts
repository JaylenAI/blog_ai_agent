/** 사이드바에서 여는 창. 주소에도 이 이름으로 적힌다. */
export const SIDEBAR_PANELS = [
  "notifications",
  "librarians",
  "stages",
  "checks",
  "style-guide",
  "tistory",
  "health",
  "settings",
] as const;

export type SidebarPanel = (typeof SIDEBAR_PANELS)[number];

export const PANEL_TITLES: Record<SidebarPanel, string> = {
  notifications: "알림",
  librarians: "자료 조사원",
  stages: "글 작성 단계",
  checks: "자동 검증 항목",
  "style-guide": "글쓰기 규칙",
  tistory: "Tistory 연결",
  health: "시스템 상태",
  settings: "종합 설정",
};

export function isSidebarPanel(name: string | null): name is SidebarPanel {
  return (SIDEBAR_PANELS as readonly (string | null)[]).includes(name);
}
