import { useCallback, useEffect, useState } from "react";
import type { GateKey } from "../../constants/pipeline-stages";
import { usePublishChecklist } from "../../hooks/use-publish-checklist";
import { approveGate, rejectGate, reviseOutline } from "../../services/pipeline/run-actions";
import { isBusy } from "../../services/pipeline/run-state";
import { useActiveRun } from "../../stores/pipeline-store";
import { useArticleStore } from "../../stores/article-store";
import { OutlinePreview } from "./OutlinePreview";
import { ContentPreview } from "./ContentPreview";
import { GateValidation } from "./GateValidation";
import { PublishChecklist } from "./PublishChecklist";
import { Icons } from "../common/Icons";

interface GateModalProps {
  gate: GateKey;
  runId: number;
  articleId: number;
  onClose: () => void;
}

export function GateModal({ gate, runId, articleId, onClose }: GateModalProps) {
  const isRunning = isBusy(useActiveRun());
  const closeGateModal = useArticleStore((s) => s.closeGateModal);
  const checklist = usePublishChecklist(runId);
  const [feedback, setFeedback] = useState("");
  const [showFeedback, setShowFeedback] = useState(false);

  const isGate1 = gate === "gate_one";
  const approveDisabled = isRunning || (!isGate1 && !checklist.complete);

  const handleApprove = useCallback(async () => {
    await approveGate(articleId, runId);
  }, [articleId, runId]);

  const handleReject = useCallback(async () => {
    if (isGate1 && feedback.trim()) {
      await reviseOutline(articleId, runId, feedback.trim());
    } else {
      await rejectGate(articleId, runId);
    }
  }, [isGate1, feedback, articleId, runId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeGateModal();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeGateModal]);

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gate-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span className="gate-badge">{isGate1 ? "GATE 1" : "GATE 2"}</span>
          <div className="modal-title" id="gate-modal-title">
            {isGate1 ? "아웃라인 검수" : "최종 검수 — Tistory 게시 전"}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <Icons.X />
          </button>
        </div>

        <div className="modal-body">
          {isGate1 ? (
            <Gate1Body />
          ) : (
            <>
              <p className="gate-lead">
                이 검수는 <strong>자동으로 넘어가지 않습니다.</strong> 결과와 본문을 확인하고
                발행할지 직접 정해 주세요.
              </p>
              <GateValidation articleId={articleId} />
              <ContentPreview />
              <PublishChecklist {...checklist} />
            </>
          )}
        </div>

        {isGate1 && showFeedback && (
          <div style={{ padding: "0 24px 12px" }}>
            <textarea
              className="gate-feedback-input"
              placeholder="예: 3번 섹션을 '기존 RAG와의 차이'로 바꿔줘"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              style={{
                width: "100%",
                resize: "vertical",
                background: "var(--bg-sub)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                padding: "10px 12px",
                fontSize: 13,
                color: "var(--text)",
                fontFamily: "inherit",
              }}
            />
          </div>
        )}

        <div className="modal-foot">
          <span className="filler">
            {isGate1
              ? showFeedback
                ? "피드백을 입력하면 아웃라인을 다시 생성합니다"
                : "Gate 1은 --auto 플래그로 건너뛸 수 있지만 기본은 사람이 검수"
              : checklist.complete
                ? "Gate 2는 절대 자동화 불가 — 사람만 결정"
                : "모든 체크리스트 항목을 확인해야 발행할 수 있습니다"}
          </span>
          {isGate1 && !showFeedback ? (
            <button
              className="btn ghost"
              onClick={() => setShowFeedback(true)}
              disabled={isRunning}
            >
              수정 요청
            </button>
          ) : (
            <button
              className="btn ghost"
              onClick={handleReject}
              disabled={isRunning}
            >
              {isGate1 && feedback.trim() ? "피드백 반영 재생성" : "수정 요청"}
            </button>
          )}
          <button
            className="btn subtle"
            onClick={onClose}
            disabled={isRunning}
          >
            나중에
          </button>
          <button
            className="btn primary"
            onClick={handleApprove}
            disabled={approveDisabled}
          >
            <Icons.Check s={13} w={2.5} />
            {isRunning
              ? "처리 중..."
              : isGate1
                ? "본문 생성 시작"
                : "Tistory에 발행 준비"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Gate1Body() {
  return (
    <>
      <div
        style={{
          fontSize: 13,
          color: "var(--text-muted)",
          marginBottom: 16,
          lineHeight: 1.55,
        }}
      >
        Stage 2~3이 완료되었습니다. 아웃라인을 확인하고 승인해 주세요.
        <br />
        진행하기 전에 구조와 출처 매핑을 확인해 주세요.
      </div>
      <OutlinePreview />
      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: "var(--bg-sub)",
          borderRadius: 8,
          fontSize: 12,
          color: "var(--text-muted)",
        }}
      >
        <strong style={{ color: "var(--text)" }}>💡 수정 예시:</strong>{" "}
        &ldquo;3번 섹션을 &lsquo;기존 RAG와의 차이&rsquo;로 바꿔줘&rdquo;
        처럼 자연어로 요청하면 아웃라인을 다시 짭니다.
      </div>
    </>
  );
}
