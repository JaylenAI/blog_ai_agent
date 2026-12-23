import { useId, useState, type ReactNode } from "react";
import { usePublishChecklist, type PublishChecklistState } from "../../hooks/use-publish-checklist";
import { approveGate, reviseContent } from "../../services/pipeline/run-actions";
import { isBusy } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun, useValidation } from "../../stores/pipeline-store";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Gauge } from "../common/Gauge";
import { Icons } from "../common/Icons";
import { tabPanelProps, Tabs, type TabItem } from "../common/Tabs";
import { ContentPreview } from "./ContentPreview";
import type { GateProps } from "./GateModal";
import { GateValidation } from "./GateValidation";
import { PublishChecklist } from "./PublishChecklist";
import { EMPTY_REVISION, RevisionForm, type RevisionDraft } from "./RevisionForm";

type FinalGateTab = "failed" | "passed" | "content" | "checklist";

const PANEL_ID = "final-gate";

/** 발행 준비로 넘어가기 전에 사람이 마지막으로 확인하는 창. */
export function FinalGate(props: GateProps) {
  const [revising, setRevising] = useState(false);
  // 돌아가서 본문을 더 보고 와도 적던 것이 남는다.
  const [draft, setDraft] = useState(EMPTY_REVISION);

  return (
    <Dialog size="lg" className="dialog-tall" onClose={props.onClose}>
      {revising ? (
        <Revising {...props} draft={draft} onChange={setDraft} onBack={() => setRevising(false)} />
      ) : (
        <Reviewing {...props} onRevise={() => setRevising(true)} />
      )}
    </Dialog>
  );
}

/** 결과와 본문을 보고 발행할지 정한다. */
function Reviewing({ runId, articleId, onClose, onRevise }: GateProps & { onRevise: () => void }) {
  const [tab, setTab] = useState<FinalGateTab>("failed");
  const [section, setSection] = useState<number>();
  const [approving, setApproving] = useState(false);
  const running = isBusy(useActiveRun());
  const checklist = usePublishChecklist(runId);
  const validations = useValidation(articleId)?.report?.validations;

  const openTab = (next: FinalGateTab) => {
    setTab(next);
    setSection(undefined);
  };
  const showSection = (next: number) => {
    setTab("content");
    setSection(next);
  };
  const approve = async () => {
    setApproving(true);
    await approveGate(articleId, runId);
    setApproving(false);
  };

  const tabs: readonly TabItem<FinalGateTab>[] = [
    { id: "failed", label: "확인 필요", badge: validations?.filter((v) => !v.passed).length },
    { id: "passed", label: "통과", badge: validations?.filter((v) => v.passed).length },
    { id: "content", label: "본문" },
    { id: "checklist", label: "발행 확인" },
  ];

  return (
    <>
      <DialogHeader note="티스토리에 올리기 전에 사람이 확인합니다">최종 검수</DialogHeader>
      <div className="dialog-tabs">
        <Tabs label="최종 검수" panelId={PANEL_ID} items={tabs} value={tab} onChange={openTab} />
      </div>
      <div className="dialog-body" key={tab} {...tabPanelProps(PANEL_ID, tab)}>
        {tab === "failed" && (
          <GateValidation articleId={articleId} passed={false} onSection={showSection} />
        )}
        {tab === "passed" && <GateValidation articleId={articleId} passed onSection={showSection} />}
        {tab === "content" && <ContentPreview section={section} />}
        {tab === "checklist" && <PublishChecklist {...checklist} />}
      </div>
      <div className="dialog-foot">
        <ChecklistProgress {...checklist}>
          {tab === "checklist" ? (
            `${checklist.total}개 가운데 ${checklist.count}개 확인`
          ) : (
            <Button tone="link" onClick={() => openTab("checklist")}>
              발행 확인 {checklist.count}/{checklist.total}
            </Button>
          )}
        </ChecklistProgress>
        <Button tone="ghost" onClick={onRevise} disabled={running}>
          수정 요청
        </Button>
        <Button onClick={onClose}>나중에</Button>
        <Button
          tone="primary"
          icon={<Icons.Check s={13} w={2.5} />}
          onClick={() => void approve()}
          busy={approving && running}
          disabled={running || !checklist.complete}
        >
          발행 준비
        </Button>
      </div>
    </>
  );
}

/** 사람이 확인할 것이 얼마나 남았는지. 다 차면 옆의 승인 단추가 켜진다. */
function ChecklistProgress({
  count,
  total,
  complete,
  children,
}: Pick<PublishChecklistState, "count" | "total" | "complete"> & { children: ReactNode }) {
  return (
    <span className="dialog-foot-note gate-progress">
      <Gauge
        size="sm"
        value={total === 0 ? 0 : count / total}
        tone={complete ? "success" : "accent"}
      />
      <span>{complete ? "모두 확인했습니다. 발행할지 정해 주세요" : children}</span>
    </span>
  );
}

interface RevisingProps extends GateProps {
  draft: RevisionDraft;
  onChange: (draft: RevisionDraft) => void;
  onBack: () => void;
}

/** 고칠 점을 적어 보낸다. 고치고 다시 검증하면 이 창이 새로 열린다. */
function Revising({ runId, articleId, draft, onChange, onBack }: RevisingProps) {
  const formId = useId();
  const [sending, setSending] = useState(false);
  const running = isBusy(useActiveRun());
  const content = useArticleStore((s) => s.articleContent) ?? "";
  const findings = useValidation(articleId)?.report?.validations.filter((v) => !v.passed) ?? [];
  const request = draft.text.trim();

  const submit = async () => {
    if (!request || running) return;
    setSending(true);
    await reviseContent(articleId, runId, request, draft.sections);
    setSending(false);
  };

  return (
    <>
      <DialogHeader>수정 요청</DialogHeader>
      <div className="dialog-body">
        <RevisionForm
          id={formId}
          draft={draft}
          onChange={onChange}
          onSubmit={() => void submit()}
          content={content}
          findings={findings}
        />
      </div>
      <div className="dialog-foot">
        <span className="dialog-foot-note">고친 뒤 다시 검증하고 최종 검수로 돌아옵니다</span>
        <Button onClick={onBack}>돌아가기</Button>
        <Button
          tone="primary"
          type="submit"
          form={formId}
          busy={sending && running}
          disabled={request === "" || running}
        >
          요청 보내기
        </Button>
      </div>
    </>
  );
}
