import type { ComponentType } from "react";
import type { SidebarPanel as PanelName } from "../../constants/panels";
import { isPanelOpen, isDocked, useUIStore } from "../../stores/ui-store";
import { Dialog, DialogHeader } from "../common/Dialog";
import {
  DashboardPanel,
  EvalPanel,
  McpPanel,
  NotificationsPanel,
  PipelinesPanel,
  SettingsPanel,
  SkillsPanel,
  StyleGuidePanel,
  SubagentsPanel,
  TistoryPanel,
} from "../panels";

const PANELS: Record<PanelName, { title: string; Panel: ComponentType }> = {
  notifications: { title: "알림", Panel: NotificationsPanel },
  dashboard: { title: "블로그 대시보드", Panel: DashboardPanel },
  runs: { title: "파이프라인 실행 이력", Panel: PipelinesPanel },
  librarians: { title: "자료 조사원", Panel: SubagentsPanel },
  stages: { title: "글 작성 단계", Panel: SkillsPanel },
  checks: { title: "자동 검증 항목", Panel: EvalPanel },
  "style-guide": { title: "글쓰기 규칙", Panel: StyleGuidePanel },
  tistory: { title: "Tistory 연결", Panel: TistoryPanel },
  health: { title: "시스템 상태", Panel: McpPanel },
  settings: { title: "종합 설정", Panel: SettingsPanel },
};

/** 사이드바에서 연 창. 사이드바가 붙어 있으면 그 오른쪽에 나온다. */
export function SidebarPanel() {
  const open = useUIStore((s) => s.sidebarPanel);
  const close = useUIStore((s) => s.setSidebarPanel);
  const beside = useUIStore((s) => isDocked(s, "sidebar") && isPanelOpen(s, "sidebar"));

  if (!open) return null;
  const { title, Panel } = PANELS[open];

  return (
    <Dialog key={open} variant="sheet" className={beside ? "beside-sidebar" : ""} onClose={() => close(null)}>
      <DialogHeader>{title}</DialogHeader>
      <div className="dialog-body">
        <Panel />
      </div>
    </Dialog>
  );
}
