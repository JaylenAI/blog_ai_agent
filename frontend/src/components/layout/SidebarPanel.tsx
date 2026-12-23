import type { ComponentType } from "react";
import { PANEL_TITLES, type SidebarPanel as PanelName } from "../../constants/panels";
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

const PANELS: Record<PanelName, ComponentType> = {
  notifications: NotificationsPanel,
  librarians: SubagentsPanel,
  stages: SkillsPanel,
  checks: EvalPanel,
  "style-guide": StyleGuidePanel,
  tistory: TistoryPanel,
  health: McpPanel,
  settings: SettingsPanel,
};

/** 사이드바에서 연 창. 사이드바가 붙어 있으면 그 오른쪽에 나온다. */
export function SidebarPanel() {
  const open = useUIStore((s) => s.sidebarPanel);
  const close = useUIStore((s) => s.setSidebarPanel);

  return <Presence>{open && <PanelDialog key={open} name={open} onClose={() => close(null)} />}</Presence>;
}

function PanelDialog({ name, onClose }: { name: PanelName; onClose: () => void }) {
  const beside = useUIStore((s) => isDocked(s, "sidebar") && isPanelOpen(s, "sidebar"));
  const Panel = PANELS[name];

  return (
    <Dialog variant="sheet" className={beside ? "beside-sidebar" : ""} onClose={onClose}>
      <DialogHeader>{PANEL_TITLES[name]}</DialogHeader>
      <div className="dialog-body">
        <Panel />
      </div>
    </Dialog>
  );
}
