import { useMemo, useState } from "react";
import { INPUT_LIMITS } from "../../constants/ui";
import { approveGate, reviseOutline } from "../../services/pipeline/run-actions";
import { isBusy, outlineOf, outlineRevisionOf } from "../../services/pipeline/run-state";
import { useActiveRun } from "../../stores/pipeline-store";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Icons } from "../common/Icons";
import type { GateProps } from "./GateModal";
import { OutlinePreview } from "./OutlinePreview";

const FORM_ID = "outline-revision";

/** 본문을 쓰기 전에 아웃라인을 확인하는 창. */
export function OutlineGate({ runId, articleId, onClose }: GateProps) {
  const run = useActiveRun();
  const running = isBusy(run);
  const outline = useMemo(() => outlineOf(run), [run]);
  const revision = useMemo(() => outlineRevisionOf(run), [run]);
  const [revising, setRevising] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [sent, setSent] = useState<"approve" | "revise" | null>(null);
  const request = feedback.trim();

  const send = async (what: "approve" | "revise", work: Promise<void>) => {
    setSent(what);
    await work;
    setSent(null);
  };

  return (
    <Dialog size={revision?.before ? "xl" : "lg"} onClose={onClose}>
      <DialogHeader>아웃라인 검수</DialogHeader>
      <div className="dialog-body">
        <p className="gate-lead">구조와 분량을 확인해 주세요. 승인하면 이 순서대로 본문을 씁니다.</p>
        <OutlinePreview outline={outline} revision={revision} />
      </div>
      {revising && (
        <form
          id={FORM_ID}
          className="gate-feedback"
          onSubmit={(e) => {
            e.preventDefault();
            if (request && !running) void send("revise", reviseOutline(articleId, runId, request));
          }}
        >
          <textarea
            className="input"
            aria-label="아웃라인 수정 요청"
            placeholder="예: 3번 섹션을 '기존 RAG와의 차이'로 바꿔 줘"
            maxLength={INPUT_LIMITS.FEEDBACK_MAX}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={3}
            autoFocus
          />
        </form>
      )}
      <div className="dialog-foot">
        {revising ? (
          <>
            <span className="dialog-foot-note">아웃라인을 다시 짜고 이 창으로 돌아옵니다</span>
            <Button onClick={() => setRevising(false)}>돌아가기</Button>
            <Button
              tone="primary"
              type="submit"
              form={FORM_ID}
              busy={running && sent === "revise"}
              disabled={request === "" || running}
            >
              요청 보내기
            </Button>
          </>
        ) : (
          <>
            <span className="dialog-foot-note" />
            <Button tone="ghost" onClick={() => setRevising(true)} disabled={running}>
              수정 요청
            </Button>
            <Button onClick={onClose}>나중에</Button>
            <Button
              tone="primary"
              icon={<Icons.Check s={13} w={2.5} />}
              onClick={() => void send("approve", approveGate(articleId, runId))}
              busy={running && sent === "approve"}
              disabled={running}
            >
              본문 생성 시작
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
