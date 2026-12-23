import { useState } from "react";
import { UNPUBLISHED } from "../../constants/article-status";
import { useSearchText } from "../../hooks/use-search-text";
import { deleteArticle } from "../../services/article-actions";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { initialsOf, useProfileStore } from "../../stores/profile-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article, ArticleStatus } from "../../types/article";
import { ConfirmModal } from "../common/ConfirmModal";
import { Icons } from "../common/Icons";
import { ArticleGroup } from "./sidebar/ArticleGroup";
import { NotificationList } from "./sidebar/NotificationList";
import { SbRow } from "./sidebar/SbRow";

const PUBLISHED: readonly ArticleStatus[] = ["published"];

export function Sidebar({ className = "" }: { className?: string }) {
  const setActiveArticle = useArticleStore((s) => s.setActiveArticle);
  const openPanel = useUIStore((s) => s.setSidebarPanel);
  const profile = useProfileStore((s) => s.profile);
  const { events } = useActiveRun();
  const [showSearch, setShowSearch] = useState(false);
  const search = useSearchText();
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const unread = useNotificationStore((s) => s.notifications.filter((n) => !n.read).length);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  const toggleSearch = () => {
    if (showSearch) search.clear();
    setShowSearch(!showSearch);
  };
  const toggleNotifs = () => {
    if (!showNotifs) markAllRead();
    setShowNotifs(!showNotifs);
  };
  const handleDelete = () => {
    if (deleteTarget) void deleteArticle(deleteTarget);
    setDeleteTarget(null);
  };

  const referenceCount = events
    .filter(
      (e) =>
        e.event_type === "stage_complete" &&
        e.stage === "researcher" &&
        e.data?.librarian,
    )
    .reduce(
      (sum, e) =>
        sum + ((e.data?.reference_count as number | undefined) ?? 0),
      0,
    );

  return (
    <aside className={`sidebar ${className}`.trim()}>
      <div className="sidebar-brand">
        <div className="brand-mark">B</div>
        <div className="brand-name">Blog Agent</div>
        <div className="brand-meta">v{__APP_VERSION__}</div>
      </div>

      <div className="sidebar-scroll">
        <div className="sb-section">
          <SbRow icon={<Icons.Search />} label="검색" onClick={toggleSearch} />
          {showSearch && (
            <input
              {...search.inputProps}
              className="sb-search"
              placeholder="제목과 본문 검색"
              aria-label="글 검색"
              autoFocus
            />
          )}
          <SbRow
            icon={<Icons.Inbox />}
            label="알림"
            count={unread > 0 ? unread : undefined}
            onClick={toggleNotifs}
          />
          {showNotifs && <NotificationList onClose={() => setShowNotifs(false)} />}
          <SbRow
            icon={<Icons.Plus />}
            label="새 글 만들기"
            onClick={() => setActiveArticle(null)}
          />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">Workspaces</div>
          <SbRow
            icon={<Icons.Folder />}
            label={[profile.blog_name, profile.author].filter(Boolean).join(" · ") || "내 블로그"}
            expanded
          />
          <ArticleGroup
            label="Drafts"
            icon={<Icons.Doc />}
            statuses={UNPUBLISHED}
            query={search.term}
            defaultOpen
            onDelete={setDeleteTarget}
          />
          <ArticleGroup
            label="Published"
            icon={<Icons.Send />}
            statuses={PUBLISHED}
            query={search.term}
            defaultOpen={false}
            onDelete={setDeleteTarget}
          />
          <SbRow
            indent={1}
            icon={<Icons.Tag />}
            label="References"
            count={referenceCount > 0 ? referenceCount : undefined}
            onClick={() => {
              const store = useUIStore.getState();
              if (!store.rightPanelOpen) store.toggleRightPanel();
              store.setRightPanelTab("references");
            }}
          />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">관리</div>
          <SbRow icon={<Icons.Layers />} label="대시보드" onClick={() => openPanel("dashboard")} />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">Agent</div>
          <SbRow icon={<Icons.Layers />} label="Pipelines" onClick={() => openPanel("pipelines")} />
          <SbRow icon={<Icons.Bot />} label="Subagents" count={4} onClick={() => openPanel("subagents")} />
          <SbRow icon={<Icons.Sparkle />} label="Skills" count={6} onClick={() => openPanel("skills")} />
          <SbRow icon={<Icons.Beaker />} label="Eval Harness" onClick={() => openPanel("eval")} />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">Settings</div>
          <SbRow icon={<Icons.Hash />} label="STYLE.md" onClick={() => openPanel("style-guide")} />
          <SbRow icon={<Icons.Globe />} label="Tistory 연결" onClick={() => openPanel("tistory")} />
          <SbRow icon={<Icons.Cog />} label="MCP & API" onClick={() => openPanel("mcp")} />
          <SbRow icon={<Icons.Cog />} label="종합 설정" onClick={() => openPanel("settings")} />
        </div>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title="아티클 삭제"
          message={`「${articleTitle(deleteTarget)}」 글을 삭제하시겠습니까? 생성된 콘텐츠와 이미지가 모두 삭제됩니다.`}
          confirmLabel="삭제"
          variant="danger"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      <div className="sb-foot">
        <div className="avatar">{initialsOf(profile)}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="sb-foot-name">{profile.author || "이름 미설정"}</div>
          <div className="sb-foot-sub">{profile.blog_url.replace(/^https?:\/\//, "") || "블로그 주소 미설정"}</div>
        </div>
      </div>
    </aside>
  );
}
