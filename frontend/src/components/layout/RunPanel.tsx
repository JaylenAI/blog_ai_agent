import { useEffect } from "react";
import { useActiveRun } from "../../stores/pipeline-store";
import { useUIStore, type RunPanelTab } from "../../stores/ui-store";
import { DialogClose } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { tabPanelProps, Tabs, type TabItem } from "../common/Tabs";
import { HistoryTab, PipelineTab, ReferencesTab, ValidationTab } from "../tabs";

const PANEL_ID = "run-panel";

const TABS: readonly TabItem<RunPanelTab>[] = [
  { id: "pipeline", label: "파이프라인", icon: <Icons.Layers s={13} /> },
  { id: "references", label: "자료", icon: <Icons.Tag s={13} /> },
  { id: "validation", label: "검증", icon: <Icons.CheckCircle s={13} /> },
  { id: "history", label: "히스토리", icon: <Icons.Doc s={13} /> },
];

export function RunPanel() {
  const tab = useUIStore((s) => s.runPanelTab);
  const setTab = useUIStore((s) => s.setRunPanelTab);
  const stage = useActiveRun().stage;

  useEffect(() => {
    if (stage === "validator" || stage === "gate_two") setTab("validation");
    else if (stage === "router") setTab("pipeline");
  }, [stage, setTab]);

  return (
    <>
      <div className="panel-tabs">
        <Tabs label="실행 정보" panelId={PANEL_ID} items={TABS} value={tab} onChange={setTab} />
        <DialogClose />
      </div>
      <div className="run-panel-body" {...tabPanelProps(PANEL_ID, tab)}>
        {tab === "pipeline" && <PipelineTab />}
        {tab === "references" && <ReferencesTab />}
        {tab === "validation" && <ValidationTab />}
        {tab === "history" && <HistoryTab />}
      </div>
    </>
  );
}
