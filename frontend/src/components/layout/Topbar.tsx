import type { ReactNode } from "react";
import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { ARTICLE_STATUS } from "../../constants/article-status";
import { TOPBAR_MIN_WIDTH } from "../../constants/layout";
import { LIST_VIEWS } from "../../constants/views";
import { useElementWidth } from "../../hooks/use-element-size";
import { cancelRun, retryRun, revalidate } from "../../services/pipeline/run-actions";
import { canResume, isBusy, runLabel, waitingGate } from "../../services/pipeline/run-state";
import { chooseTheme } from "../../services/theme";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useProfileStore } from "../../stores/profile-store";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import { Icons } from "../common/Icons";
import { Menu, type MenuAction } from "../common/Menu";

type TopbarSize = "full" | "cozy" | "compact";

interface TopbarAction extends MenuAction {
  tone?: "accent" | "danger";
  /** 이만큼 넓으면 밖에 꺼내 둔다. 그보다 좁으면 「더 보기」 에 들어간다. */
  shownFrom: Exclude<TopbarSize, "compact">;
}

function sizeOf(width: number | null): TopbarSize {
  if (width === null || width >= TOPBAR_MIN_WIDTH.full) return "full";
  return width >= TOPBAR_MIN_WIDTH.cozy ? "cozy" : "compact";
}

async function saveObsidian(articleId: number): Promise<void> {
  const { addToast } = useToastStore.getState();
  try {
    const { data } = await api.articles.saveObsidian(articleId);
    addToast({ type: "success", message: `Obsidian에 「${data?.name}」 노트로 저장했습니다` });
  } catch (e) {
    addToast({ type: "error", message: `Obsidian에 저장하지 못했습니다: ${reasonOf(e)}` });
  }
}

export function Topbar() {
  const [ref, width] = useElementWidth();
  const size = sizeOf(width);
  const actions = useTopbarActions();
  const inline = actions.filter(
    ({ shownFrom }) => size === "full" || (size === "cozy" && shownFrom === "cozy"),
  );
  const hidden = actions.filter((action) => !inline.includes(action));
  const togglePanel = useUIStore((s) => s.togglePanel);
  const writing = useArticleStore((s) => s.view === "write");

  return (
    <header ref={ref} className="topbar" data-size={size}>
      <button
        type="button"
        className="icon-btn"
        title="메뉴"
        aria-label="메뉴 열고 닫기"
        onClick={() => togglePanel("sidebar")}
      >
        <Icons.Sidebar />
      </button>
      <Breadcrumb full={size === "full"} />

      <div className="topbar-right">
        <RunPill />
        {inline.map(({ id, label, icon, tone, disabled, onSelect }) => (
          <button
            key={id}
            type="button"
            className={`icon-btn ${tone ?? ""}`.trim()}
            disabled={disabled}
            onClick={onSelect}
          >
            {icon} {label}
          </button>
        ))}
        {writing && size === "compact" && (
          <button
            type="button"
            className="icon-btn"
            title="실행 정보"
            aria-label="실행 정보"
            onClick={() => togglePanel("run")}
          >
            <Icons.Layers />
          </button>
        )}
        {writing && size !== "compact" && (
          <button type="button" className="icon-btn primary" onClick={() => togglePanel("run")}>
            실행 정보
          </button>
        )}
        {hidden.length > 0 && <Menu label="더 보기" actions={hidden} />}
      </div>
    </header>
  );
}

function Breadcrumb({ full }: { full: boolean }) {
  const blogName = useProfileStore((s) => s.profile.blog_name);
  const article = useArticleStore((s) => s.activeArticle);
  const view = useArticleStore((s) => s.view);
  const name = view === "write" ? "새 글" : LIST_VIEWS[view];
  const parents = full ? [blogName, article && ARTICLE_STATUS[article.status].label].filter(Boolean) : [];

  return (
    <div className="crumbs">
      {parents.map((name) => (
        <span key={name} className="crumb">
          {name}
        </span>
      ))}
      <span className="crumb last">{article ? articleTitle(article) : name}</span>
    </div>
  );
}

/** 지금 어느 단계인지. 검수를 기다리면 눌러서 검수 창을 연다. */
function RunPill() {
  const run = useActiveRun();
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const openGateModal = useArticleStore((s) => s.openGateModal);
  const label = runLabel(run);
  const gate = waitingGate(run);
  const { runId } = run;
  if (!label) return null;

  const className = `pipeline-pill ${label.tone}`;
  const content: ReactNode = (
    <>
      {label.tone === "live" && <span className="pulse" />}
      <span className="pipeline-pill-text">{label.text}</span>
    </>
  );
  if (gate === null || runId === null || articleId === undefined) {
    return <span className={className}>{content}</span>;
  }
  return (
    <button
      type="button"
      className={className}
      title="검수 창 열기"
      onClick={() => openGateModal({ gate, runId, articleId })}
    >
      {content}
    </button>
  );
}

function useTopbarActions(): readonly TopbarAction[] {
  const view = useArticleStore((s) => s.view);
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const hasContent = useArticleStore((s) => Boolean(s.articleContent));
  const theme = useUIStore((s) => s.theme);
  const setPublishKitOpen = useUIStore((s) => s.setPublishKitOpen);
  const run = useActiveRun();
  const { runId } = run;
  const waiting = waitingGate(run) !== null;

  const actions: TopbarAction[] = [];
  if (articleId !== undefined && runId !== null && canResume(run)) {
    actions.push({
      id: "retry",
      label: run.status === "failed" ? "재시도" : "이어서 하기",
      icon: <Icons.Sparkle s={13} />,
      tone: "accent",
      shownFrom: "cozy",
      onSelect: () => void retryRun(articleId, runId),
    });
  }
  if (articleId !== undefined && runId !== null && (isBusy(run) || waiting)) {
    actions.push({
      id: "cancel",
      label: "취소",
      icon: <Icons.X s={13} />,
      tone: "danger",
      shownFrom: "cozy",
      onSelect: () => void cancelRun(articleId, runId),
    });
  }
  if (articleId !== undefined && hasContent && !isBusy(run) && !waiting) {
    actions.push(
      {
        id: "revalidate",
        label: "재검증",
        icon: <Icons.CheckCircle s={13} />,
        shownFrom: "full",
        onSelect: () => void revalidate(articleId),
      },
      {
        id: "obsidian",
        label: "Obsidian",
        icon: <Icons.Doc s={13} />,
        shownFrom: "full",
        onSelect: () => void saveObsidian(articleId),
      },
    );
  }
  if (view === "write") {
    actions.push({
      id: "publish",
      label: "발행 준비",
      icon: <Icons.Send s={14} />,
      shownFrom: "cozy",
      disabled: articleId === undefined,
      onSelect: () => setPublishKitOpen(true),
    });
  }
  actions.push({
    id: "theme",
    label: theme === "light" ? "어둡게" : "밝게",
    icon: theme === "light" ? <Icons.Moon s={14} /> : <Icons.Sun s={14} />,
    shownFrom: "full",
    onSelect: () => chooseTheme(theme === "light" ? "dark" : "light"),
  });
  return actions;
}
