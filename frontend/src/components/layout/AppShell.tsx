import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useProfileStore } from "../../stores/profile-store";
import { useArticles } from "../../hooks/use-articles";
import { useRestorePipeline } from "../../hooks/use-restore-pipeline";
import { useIsMobile, useIsTablet } from "../../hooks/use-media-query";
import { api } from "../../api/client";
import { Sidebar } from "./Sidebar";
import { SidebarPanel } from "./SidebarPanel";
import { Topbar } from "./Topbar";
import { Launcher } from "../editor/Launcher";
import { ToastContainer } from "../common/ToastContainer";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { startArticle, type StartOptions } from "../../services/pipeline/run-actions";
import { loadValidations } from "../../services/pipeline/validations";

const Editor = lazy(() =>
  import("../editor/Editor").then((m) => ({ default: m.Editor })),
);
const GateModal = lazy(() =>
  import("../gate/GateModal").then((m) => ({ default: m.GateModal })),
);
const RightPanel = lazy(() =>
  import("./RightPanel").then((m) => ({ default: m.RightPanel })),
);
const PublishKitModal = lazy(() =>
  import("../publish/PublishKitModal").then((m) => ({
    default: m.PublishKitModal,
  })),
);

export function AppShell() {
  const {
    sidebarOpen,
    rightPanelOpen,
    activeArticle,
    gateModal,
    closeGateModal,
    setArticleContent,
    addToast,
  } = useAppStore();

  const theme = useAppStore((s) => s.theme);
  const density = useAppStore((s) => s.density);
  const accentHue = useAppStore((s) => s.accentHue);
  const publishKitOpen = useAppStore((s) => s.publishKitOpen);
  const setPublishKitOpen = useAppStore((s) => s.setPublishKitOpen);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (density !== "default") {
      root.setAttribute("data-density", density);
    } else {
      root.removeAttribute("data-density");
    }
    root.style.setProperty("--accent", `oklch(55% 0.13 ${accentHue})`);
    root.style.setProperty("--accent-soft", `oklch(55% 0.13 ${accentHue} / 0.10)`);
    root.style.setProperty("--accent-strong", `oklch(45% 0.16 ${accentHue})`);
  }, [theme, density, accentHue]);

  const { refetch } = useArticles();
  useRestorePipeline();

  const loadProfile = useProfileStore((s) => s.load);
  useEffect(() => {
    loadProfile().catch((err: unknown) => {
      const reason = err instanceof Error ? err.message : "알 수 없는 오류";
      addToast({ type: "error", message: `프로필을 불러오지 못했습니다: ${reason}` });
    });
  }, [loadProfile, addToast]);

  const [contentLoading, setContentLoading] = useState(false);
  const contentFetchId = useRef(0);

  const activeArticleId = activeArticle?.id;
  useEffect(() => {
    if (activeArticleId === undefined) return;
    const fetchId = ++contentFetchId.current;
    setContentLoading(true);
    api.articles
      .getContent(activeArticleId)
      .then((content) => {
        if (fetchId !== contentFetchId.current) return;
        setArticleContent(content);
      })
      .catch(() => {
        if (fetchId !== contentFetchId.current) return;
      })
      .finally(() => {
        if (fetchId === contentFetchId.current) setContentLoading(false);
      });
  }, [activeArticleId, setArticleContent]);

  useEffect(() => {
    if (activeArticleId !== undefined) void loadValidations(activeArticleId);
  }, [activeArticleId]);

  const handleStart = useCallback(
    async (options: StartOptions) => {
      try {
        await startArticle(options);
        void refetch();
      } catch (err) {
        const reason = err instanceof Error ? err.message : "알 수 없는 오류";
        addToast({ type: "error", message: `글 생성 실패: ${reason}` });
      }
    },
    [refetch, addToast],
  );

  const error = useActiveRun().error;

  const isMobile = useIsMobile();
  const isTablet = useIsTablet();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isMobile) setMobileSidebarOpen(false);
  }, [isMobile]);

  return (
    <div
      className="app"
      data-sidebar={sidebarOpen ? "open" : "collapsed"}
      data-right={rightPanelOpen ? "shown" : "hidden"}
    >
      <Sidebar className={mobileSidebarOpen ? "open" : ""} />
      {isMobile && mobileSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      <Topbar
        hamburger={isMobile}
        onHamburgerClick={() => setMobileSidebarOpen((v) => !v)}
      />

      <main className="main">
        {error && <div className="error-banner">{error.length > 200 ? `${error.slice(0, 200)}…` : error}</div>}

        <Suspense>
          {activeArticle ? (
            contentLoading ? (
              <LoadingSpinner message="콘텐츠 불러오는 중..." />
            ) : (
              <Editor article={activeArticle} />
            )
          ) : (
            <Launcher onStart={handleStart} />
          )}
        </Suspense>
      </main>

      <Suspense>
        <RightPanel className={isTablet && rightPanelOpen ? "open" : ""} />

        {gateModal && (
          <GateModal
            key={gateModal.runId}
            gate={gateModal.gate}
            runId={gateModal.runId}
            articleId={gateModal.articleId}
            onClose={closeGateModal}
          />
        )}
      </Suspense>

      <SidebarPanel />

      <Suspense>
        {activeArticle && publishKitOpen && (
          <PublishKitModal
            articleId={activeArticle.id}
            onClose={() => setPublishKitOpen(false)}
          />
        )}
      </Suspense>

      <ToastContainer />
    </div>
  );
}
