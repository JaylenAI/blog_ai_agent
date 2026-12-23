import { useState, type ComponentType } from "react";
import { tabPanelProps, Tabs } from "../common/Tabs";
import { BatchEditPanel } from "./BatchEditPanel";
import { GeneralForm } from "./settings/GeneralForm";
import { ObsidianForm } from "./settings/ObsidianForm";
import { PersonaForm } from "./settings/PersonaForm";
import { ProfileForm } from "./settings/ProfileForm";

const PANEL_ID = "settings";

const TABS = [
  { id: "profile", label: "프로필", Form: ProfileForm },
  { id: "persona", label: "말투", Form: PersonaForm },
  { id: "obsidian", label: "Obsidian", Form: ObsidianForm },
  { id: "general", label: "일반", Form: GeneralForm },
  { id: "batch", label: "일괄 편집", Form: BatchEditPanel },
] as const satisfies readonly { id: string; label: string; Form: ComponentType }[];

type TabId = (typeof TABS)[number]["id"];

export function SettingsPanel() {
  const [active, setActive] = useState<TabId>("profile");
  return (
    <>
      <div className="dialog-tabs sticky">
        <Tabs label="설정" panelId={PANEL_ID} items={TABS} value={active} onChange={setActive} />
      </div>
      <div {...tabPanelProps(PANEL_ID, active)}>
        {TABS.map(({ id, Form }) => active === id && <Form key={id} />)}
      </div>
    </>
  );
}
