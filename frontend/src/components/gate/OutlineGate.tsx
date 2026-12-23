import { useState } from "react";
import { approveGate, rejectGate, reviseOutline } from "../../services/pipeline/run-actions";
import { isBusy } from "../../services/pipeline/run-state";
import { useActiveRun } from "../../stores/pipeline-store";
import { Dialog, DialogHeader } from "../common/Dialog";
import { Icons } from "../common/Icons";
import type { GateProps } from "./GateModal";
import { OutlinePreview } from "./OutlinePreview";

/** 본문을 쓰기 전에 아웃라인을 확인하는 창. */
export function OutlineGate({ runId, articleId, onClose }: GateProps) {
  const running = isBusy(useActiveRun());
  // 「수정 요청」 을 누르기 전에는 null 이다.
  const [feedback, setFeedback] = useState<string | null>(null);
  const request = feedback?.trim() ?? "";

  const requestChange = () => {
    if (feedback === null) setFeedback("");
    else if (request) void reviseOutline(articleId, runId, request);
    else void rejectGate(articleId, runId);
  };

  return (
    <Dialog size="lg" onClose={onClose}>
      <DialogHeader lead={<span className="gate-badge">GATE 1</span>}>아웃라인 검수</DialogHeader>
      <div className="dialog-body">
        <p className="gate-lead">구조와 분량을 확인해 주세요. 승인하면 이 순서대로 본문을 씁니다.</p>
        <OutlinePreview />
        <p className="gate-tip">
          <strong>수정 예시</strong> “3번 섹션을 ‘기존 RAG와의 차이’로 바꿔줘”처럼 적으면 아웃라인을
          다시 짭니다.
        </p>
      </div>
      {feedback !== null && (
        <div className="gate-feedback">
          <textarea
            className="gate-feedback-input"
            aria-label="아웃라인 수정 요청"
            placeholder="예: 3번 섹션을 '기존 RAG와의 차이'로 바꿔줘"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={3}
            autoFocus
          />
        </div>
      )}
      <div className="dialog-foot">
        <span className="dialog-foot-note">
          {feedback !== null && "바꿀 점을 적으면 아웃라인을 다시 만듭니다"}
        </span>
        <button type="button" className="btn ghost" onClick={requestChange} disabled={running}>
          {request ? "피드백 반영 재생성" : "수정 요청"}
        </button>
        <button type="button" className="btn subtle" onClick={onClose} disabled={running}>
          나중에
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => void approveGate(articleId, runId)}
          disabled={running}
        >
          <Icons.Check s={13} w={2.5} />
          {running ? "처리 중..." : "본문 생성 시작"}
        </button>
      </div>
    </Dialog>
  );
}
