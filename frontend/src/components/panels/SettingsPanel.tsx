import { useState, type ComponentType } from "react";
import { BatchEditPanel } from "./BatchEditPanel";
import { GeneralForm } from "./settings/GeneralForm";
import { ObsidianForm } from "./settings/ObsidianForm";
import { PersonaForm } from "./settings/PersonaForm";
import { ProfileForm } from "./settings/ProfileForm";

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
    <div className="settings-panel">
      <div className="settings-tabs" role="tablist" aria-label="설정">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={active === id}
            aria-controls="settings-body"
            className={`settings-tab ${active === id ? "active" : ""}`}
            onClick={() => setActive(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="settings-body"
        id="settings-body"
        role="tabpanel"
        aria-labelledby={`settings-tab-${active}`}
      >
        {TABS.map(({ id, Form }) => active === id && <Form key={id} />)}
      </div>
    </div>
  );
}
