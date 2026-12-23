import { useState } from "react";
import { PUBLISH_CHECKLIST } from "../../constants/publish-checklist";
import { usePublishChecklist } from "../../hooks/use-publish-checklist";
import { approveGate, rejectGate } from "../../services/pipeline/run-actions";
import { isBusy } from "../../services/pipeline/run-state";
import { useActiveRun, useValidation } from "../../stores/pipeline-store";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { tabPanelProps, Tabs, type TabItem } from "../common/Tabs";
import { ContentPreview } from "./ContentPreview";
import type { GateProps } from "./GateModal";
import { GateValidation } from "./GateValidation";
import { PublishChecklist } from "./PublishChecklist";

type FinalGateTab = "failed" | "passed" | "content" | "checklist";

const PANEL_ID = "final-gate";

/** 발행 준비로 넘어가기 전에 사람이 마지막으로 확인하는 창. */
export function FinalGate({ runId, articleId, onClose }: GateProps) {
  const [tab, setTab] = useState<FinalGateTab>("failed");
  const running = isBusy(useActiveRun());
  const checklist = usePublishChecklist(runId);
  const validations = useValidation(articleId)?.report?.validations;
  const progress = `${checklist.count}/${PUBLISH_CHECKLIST.length}`;

  const tabs: readonly TabItem<FinalGateTab>[] = [
    { id: "failed", label: "확인 필요", badge: validations?.filter((v) => !v.passed).length },
    { id: "passed", label: "통과", badge: validations?.filter((v) => v.passed).length },
    { id: "content", label: "본문" },
    { id: "checklist", label: "발행 확인", badge: progress },
  ];

  return (
    <Dialog size="lg" className="dialog-tall" onClose={onClose}>
      <DialogHeader lead={<span className="gate-badge">GATE 2</span>}>
        최종 검수 — Tistory 게시 전
      </DialogHeader>
      <div className="dialog-tabs">
        <Tabs label="최종 검수" panelId={PANEL_ID} items={tabs} value={tab} onChange={setTab} />
      </div>
      <div className="dialog-body" key={tab} {...tabPanelProps(PANEL_ID, tab)}>
        {tab === "failed" && <GateValidation articleId={articleId} passed={false} />}
        {tab === "passed" && <GateValidation articleId={articleId} passed />}
        {tab === "content" && <ContentPreview />}
        {tab === "checklist" && <PublishChecklist {...checklist} />}
      </div>
      <div className="dialog-foot">
        <span className="dialog-foot-note">
          {checklist.complete ? (
            "자동으로 넘어가지 않습니다. 발행할지 직접 정해 주세요"
          ) : tab === "checklist" ? (
            "모두 확인하면 발행 준비로 넘어갈 수 있습니다"
          ) : (
            <button type="button" className="link-btn" onClick={() => setTab("checklist")}>
              발행 확인 {progress} — 마저 확인하기
            </button>
          )}
        </span>
        <button
          type="button"
          className="btn ghost"
          onClick={() => void rejectGate(articleId, runId)}
          disabled={running}
        >
          수정 요청
        </button>
        <button type="button" className="btn subtle" onClick={onClose} disabled={running}>
          나중에
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => void approveGate(articleId, runId)}
          disabled={running || !checklist.complete}
        >
          <Icons.Check s={13} w={2.5} />
          {running ? "처리 중..." : "Tistory에 발행 준비"}
        </button>
      </div>
    </Dialog>
  );
}
