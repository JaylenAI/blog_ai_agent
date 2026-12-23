import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useProfileStore } from "../../stores/profile-store";
import { useArticleContent } from "../../hooks/use-article-content";
import { useArticles } from "../../hooks/use-articles";
import { useRestorePipeline } from "../../hooks/use-restore-pipeline";
import { useIsMobile, useIsTablet } from "../../hooks/use-media-query";
import { reasonOf } from "../../api/errors";
import { Sidebar } from "./Sidebar";
import { SidebarPanel } from "./SidebarPanel";
import { Topbar } from "./Topbar";
import { Launcher } from "../editor/Launcher";
import { ToastContainer } from "../common/ToastContainer";
import { ErrorState } from "../common/ErrorState";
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
      const reason = reasonOf(err);
      addToast({ type: "error", message: `프로필을 불러오지 못했습니다: ${reason}` });
    });
  }, [loadProfile, addToast]);

  const activeArticleId = activeArticle?.id;
  const content = useArticleContent(activeArticleId);

  useEffect(() => {
    if (activeArticleId !== undefined) void loadValidations(activeArticleId);
  }, [activeArticleId]);

  const handleStart = useCallback(
    async (options: StartOptions) => {
      try {
        await startArticle(options);
        void refetch();
      } catch (err) {
        const reason = reasonOf(err);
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
            content.loading ? (
              <LoadingSpinner message="콘텐츠 불러오는 중..." />
            ) : content.failure !== null ? (
              <ErrorState
                message={`본문을 불러오지 못했습니다: ${content.failure}`}
                onRetry={() => void content.reload()}
              />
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
