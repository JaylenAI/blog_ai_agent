import type { ComponentType } from "react";
import type { SidebarPanel as PanelName } from "../../constants/panels";
import { isPanelOpen, isDocked, useUIStore } from "../../stores/ui-store";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Presence } from "../common/Presence";
import {
  EvalPanel,
  McpPanel,
  NotificationsPanel,
  SettingsPanel,
  SkillsPanel,
  StyleGuidePanel,
  SubagentsPanel,
  TistoryPanel,
} from "../panels";

const PANELS: Record<PanelName, { title: string; Panel: ComponentType }> = {
  notifications: { title: "알림", Panel: NotificationsPanel },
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

  return <Presence>{open && <PanelDialog key={open} name={open} onClose={() => close(null)} />}</Presence>;
}

function PanelDialog({ name, onClose }: { name: PanelName; onClose: () => void }) {
  const beside = useUIStore((s) => isDocked(s, "sidebar") && isPanelOpen(s, "sidebar"));
  const { title, Panel } = PANELS[name];

  return (
    <Dialog variant="sheet" className={beside ? "beside-sidebar" : ""} onClose={onClose}>
      <DialogHeader>{title}</DialogHeader>
      <div className="dialog-body">
        <Panel />
      </div>
    </Dialog>
  );
}
