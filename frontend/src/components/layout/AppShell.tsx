import { Suspense, useEffect } from "react";
import { reasonOf } from "../../api/errors";
import { useArticleContent } from "../../hooks/use-article-content";
import { useRestorePipeline } from "../../hooks/use-restore-pipeline";
import { lazyPart } from "../../services/lazy-part";
import { startArticle, type StartOptions } from "../../services/pipeline/run-actions";
import { loadValidations } from "../../services/pipeline/validations";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useProfileStore } from "../../stores/profile-store";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import { Dialog, DialogHeader } from "../common/Dialog";
import { ErrorAdvice, ErrorBoundary, ReloadButton } from "../common/ErrorBoundary";
import { ErrorState } from "../common/ErrorState";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { ToastContainer } from "../common/ToastContainer";
import { Launcher } from "../editor/Launcher";
import { Sidebar } from "./Sidebar";
import { SidebarPanel } from "./SidebarPanel";
import { SidePanel } from "./SidePanel";
import { Topbar } from "./Topbar";

const Editor = lazyPart(
  () => import("../editor/Editor"),
  (m) => m.Editor,
);
const GateModal = lazyPart(
  () => import("../gate/GateModal"),
  (m) => m.GateModal,
);
const RunPanel = lazyPart(
  () => import("./RunPanel"),
  (m) => m.RunPanel,
);
const PublishKitModal = lazyPart(
  () => import("../publish/PublishKitModal"),
  (m) => m.PublishKitModal,
);

const MAX_ERROR_CHARS = 200;

function toastError(what: string, err: unknown): void {
  useToastStore.getState().addToast({ type: "error", message: `${what}: ${reasonOf(err)}` });
}

async function handleStart(options: StartOptions): Promise<void> {
  try {
    await startArticle(options);
  } catch (err) {
    toastError("글 생성 실패", err);
  }
}

export function AppShell() {
  const theme = useUIStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useRestorePipeline();

  const loadProfile = useProfileStore((s) => s.load);
  useEffect(() => {
    loadProfile().catch((err: unknown) => toastError("프로필을 불러오지 못했습니다", err));
  }, [loadProfile]);

  return (
    <div className="app">
      <SidePanel side="sidebar" label="메뉴" className="sidebar">
        <ErrorBoundary>
          <Sidebar />
        </ErrorBoundary>
      </SidePanel>
      <Topbar />
      <main className="main">
        <RunError />
        <MainView />
      </main>
      <SidePanel side="run" label="실행 정보" className="run-panel">
        <ErrorBoundary>
          <Suspense>
            <RunPanel />
          </Suspense>
        </ErrorBoundary>
      </SidePanel>
      <Overlays />
      <ToastContainer />
    </div>
  );
}

function RunError() {
  const error = useActiveRun().error;
  if (!error) return null;
  return (
    <div className="error-banner" role="alert">
      {error.length > MAX_ERROR_CHARS ? `${error.slice(0, MAX_ERROR_CHARS)}…` : error}
    </div>
  );
}

/** 연 글, 또는 새 글을 시작하는 화면. */
function MainView() {
  const article = useArticleStore((s) => s.activeArticle);
  const articleId = article?.id;
  const content = useArticleContent(articleId);

  useEffect(() => {
    if (articleId !== undefined) void loadValidations(articleId);
  }, [articleId]);

  if (!article) return <Launcher onStart={handleStart} />;
  if (content.loading) return <LoadingSpinner message="콘텐츠 불러오는 중..." />;
  if (content.failure !== null) {
    return (
      <ErrorState
        message={`본문을 불러오지 못했습니다: ${content.failure}`}
        onRetry={() => void content.reload()}
      />
    );
  }
  return (
    <ErrorBoundary key={article.id}>
      <Suspense fallback={<LoadingSpinner message="편집기를 준비하는 중..." />}>
        <Editor article={article} />
      </Suspense>
    </ErrorBoundary>
  );
}

function Overlays() {
  const gate = useArticleStore((s) => s.gateModal);
  const closeGate = useArticleStore((s) => s.closeGateModal);
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const publishKitOpen = useUIStore((s) => s.publishKitOpen);
  const setPublishKitOpen = useUIStore((s) => s.setPublishKitOpen);

  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);
  const closeAll = () => {
    setSidebarPanel(null);
    setPublishKitOpen(false);
    closeGate();
  };

  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <BrokenDialog
          error={error}
          onClose={() => {
            closeAll();
            reset();
          }}
        />
      )}
    >
      <SidebarPanel />
      <Suspense>
        {articleId !== undefined && publishKitOpen && (
          <PublishKitModal articleId={articleId} onClose={() => setPublishKitOpen(false)} />
        )}
        {gate && <GateModal key={gate.runId} {...gate} onClose={closeGate} />}
      </Suspense>
    </ErrorBoundary>
  );
}

function BrokenDialog({ error, onClose }: { error: Error; onClose: () => void }) {
  return (
    <Dialog size="sm" onClose={onClose}>
      <DialogHeader>창을 표시하지 못했습니다</DialogHeader>
      <div className="dialog-body">
        <ErrorAdvice error={error} />
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn subtle" onClick={onClose}>
          닫기
        </button>
        <ReloadButton />
      </div>
    </Dialog>
  );
}
