import { Suspense } from "react";
import { useKeepFocus } from "../../hooks/use-keep-focus";
import { useQuickOpenKey } from "../../hooks/use-quick-open-key";
import { lazyPart } from "../../services/lazy-part";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useUIStore } from "../../stores/ui-store";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { ErrorAdvice, ErrorBoundary, ReloadButton } from "../common/ErrorBoundary";
import { Presence } from "../common/Presence";
import { ToastContainer } from "../common/ToastContainer";
import { Tooltip } from "../common/Tooltip";
import { QuickOpen } from "../quick-open/QuickOpen";
import { MainView } from "./MainView";
import { Sidebar } from "./Sidebar";
import { SidebarPanel } from "./SidebarPanel";
import { SidePanel } from "./SidePanel";
import { Topbar } from "./Topbar";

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

export function AppShell() {
  const writing = useArticleStore((s) => s.view === "write");
  const main = useKeepFocus<HTMLElement>();
  useQuickOpenKey();
  return (
    <div className="app">
      <button type="button" className="btn primary skip-link" onClick={() => main.current?.focus()}>
        본문으로 건너뛰기
      </button>
      <SidePanel side="sidebar" label="메뉴" className="sidebar">
        <ErrorBoundary>
          <Sidebar />
        </ErrorBoundary>
      </SidePanel>
      <Topbar />
      <main ref={main} className="main" tabIndex={-1}>
        <RunError />
        <MainView />
      </main>
      {writing && (
        <SidePanel side="run" label="실행 정보" className="run-panel">
          <ErrorBoundary>
            <Suspense>
              <RunPanel />
            </Suspense>
          </ErrorBoundary>
        </SidePanel>
      )}
      <Overlays />
      <ToastContainer />
      <Tooltip />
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

function Overlays() {
  const gate = useArticleStore((s) => s.gateModal);
  const closeGate = useArticleStore((s) => s.closeGateModal);
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const publishKitOpen = useUIStore((s) => s.publishKitOpen);
  const setPublishKitOpen = useUIStore((s) => s.setPublishKitOpen);

  const quickOpen = useUIStore((s) => s.quickOpen);
  const setQuickOpen = useUIStore((s) => s.setQuickOpen);
  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);
  const closeAll = () => {
    setQuickOpen(false);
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
      <Presence>{quickOpen && <QuickOpen onClose={() => setQuickOpen(false)} />}</Presence>
      <Suspense>
        <Presence>
          {articleId !== undefined && publishKitOpen && (
            <PublishKitModal articleId={articleId} onClose={() => setPublishKitOpen(false)} />
          )}
        </Presence>
        <Presence>{gate && <GateModal key={gate.runId} {...gate} onClose={closeGate} />}</Presence>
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
        <Button onClick={onClose}>닫기</Button>
        <ReloadButton />
      </div>
    </Dialog>
  );
}
