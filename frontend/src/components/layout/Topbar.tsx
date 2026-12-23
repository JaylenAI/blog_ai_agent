import { useCallback } from "react";
import { api } from "../../api/client";
import { useAppStore } from "../../stores/app-store";
import { useProfileStore } from "../../stores/profile-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { cancelRun, retryRun, revalidate } from "../../services/pipeline/run-actions";
import { isBusy, runLabel, waitingGate } from "../../services/pipeline/run-state";
import { Icons } from "../common/Icons";

export function Topbar({
  hamburger = false,
  onHamburgerClick,
}: {
  hamburger?: boolean;
  onHamburgerClick?: () => void;
} = {}) {
  const {
    toggleSidebar,
    toggleRightPanel,
    activeArticle,
    openGateModal,
    gateModal,
    theme,
    setTheme,
    setPublishKitOpen,
    addToast,
  } = useAppStore();

  const workspaceName = useProfileStore((s) => s.profile.blog_name);
  const run = useActiveRun();
  const label = runLabel(run);
  const gate = waitingGate(run);
  const articleId = activeArticle?.id;
  const { runId } = run;
  const canRetry = run.status === "failed" && runId !== null;
  const canCancel = (isBusy(run) || gate !== null) && runId !== null;

  const handleSaveObsidian = useCallback(async () => {
    if (!activeArticle) return;
    try {
      const res = await api.articles.saveObsidian(activeArticle.id);
      if (res.success) {
        addToast({ type: "success", message: "Obsidian 저장 완료" });
      } else {
        addToast({ type: "error", message: res.error ?? "Obsidian 저장 실패" });
      }
    } catch {
      addToast({ type: "error", message: "Obsidian 저장 실패 — vault 경로를 확인해 주세요" });
    }
  }, [activeArticle, addToast]);

  const articleContent = useAppStore((s) => s.articleContent);
  const hasContent = !!articleContent;

  return (
    <header className="topbar">
      {hamburger ? (
        <button className="icon-btn hamburger-btn" title="메뉴" aria-label="메뉴 열기" onClick={onHamburgerClick}>
          <Icons.Menu />
        </button>
      ) : (
        <button className="icon-btn" title="사이드바" aria-label="사이드바 토글" onClick={toggleSidebar}>
          <Icons.Sidebar />
        </button>
      )}
      <div className="crumbs">
        <span className="crumb">{workspaceName}</span>
        <span className="sep">/</span>
        <span className="crumb">Drafts</span>
        <span className="sep">/</span>
        <span className="crumb last">
          {activeArticle
            ? (activeArticle.title ?? activeArticle.topic)
            : "새 글"}
        </span>
      </div>

      <div className="topbar-right">
        {label && (
          <button
            className={`pipeline-pill ${label.tone}`}
            onClick={() => {
              if (gate && runId !== null && articleId !== undefined && gateModal === null) {
                openGateModal({ gate, runId, articleId });
              }
            }}
            title={gate ? "검수 창 열기" : ""}
          >
            {label.tone === "live" && <span className="pulse" />}
            {label.text}
          </button>
        )}
        {canRetry && articleId !== undefined && (
          <button className="icon-btn retry-btn" onClick={() => void retryRun(articleId, runId)}>
            <Icons.Sparkle s={13} /> 재시도
          </button>
        )}
        {canCancel && articleId !== undefined && (
          <button className="icon-btn cancel-btn" onClick={() => void cancelRun(articleId, runId)}>
            <Icons.X s={13} /> 취소
          </button>
        )}
        {hasContent && articleId !== undefined && !isBusy(run) && gate === null && (
          <>
            <button className="icon-btn" title="재검증" onClick={() => void revalidate(articleId)}>
              <Icons.CheckCircle s={13} /> 재검증
            </button>
            <button className="icon-btn" title="Obsidian 저장" onClick={handleSaveObsidian}>
              <Icons.Doc s={13} /> Obsidian
            </button>
          </>
        )}
        <button
          className="icon-btn"
          title="발행 준비"
          disabled={!activeArticle}
          onClick={() => setPublishKitOpen(true)}
        >
          <Icons.Send s={14} /> 발행 준비
        </button>
        <button
          className="icon-btn ghost"
          title={theme === "light" ? "다크 모드" : "라이트 모드"}
          aria-label="테마 전환"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          {theme === "light" ? <Icons.Moon s={14} /> : <Icons.Sun s={14} />}
        </button>
        <button className="icon-btn primary" aria-label="파이프라인 패널" onClick={toggleRightPanel}>
          파이프라인
        </button>
      </div>
    </header>
  );
}
