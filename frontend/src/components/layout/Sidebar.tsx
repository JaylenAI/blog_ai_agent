import { useState } from "react";
import { UNPUBLISHED } from "../../constants/article-status";
import { useSearchText } from "../../hooks/use-search-text";
import { deleteArticle, showArticle } from "../../services/article-actions";
import { articleTitle } from "../../stores/article-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { initialsOf, useProfileStore } from "../../stores/profile-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article, ArticleStatus } from "../../types/article";
import { ConfirmModal } from "../common/ConfirmModal";
import { DialogClose } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { ArticleGroup } from "./sidebar/ArticleGroup";
import { SbRow } from "./sidebar/SbRow";

const PUBLISHED: readonly ArticleStatus[] = ["published"];

export function Sidebar() {
  const openPanel = useUIStore((s) => s.setSidebarPanel);
  const showRunPanel = useUIStore((s) => s.showRunPanel);
  const profile = useProfileStore((s) => s.profile);
  const { events } = useActiveRun();
  const [showSearch, setShowSearch] = useState(false);
  const search = useSearchText();
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const unread = useNotificationStore((s) => s.notifications.filter((n) => !n.read).length);

  const toggleSearch = () => {
    if (showSearch) search.clear();
    setShowSearch(!showSearch);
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
    <>
      <div className="sidebar-brand">
        <div className="brand-mark">B</div>
        <div className="brand-name">Blog Agent</div>
        <div className="brand-meta">v{__APP_VERSION__}</div>
        <DialogClose />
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
            onClick={() => openPanel("notifications")}
          />
          <SbRow
            icon={<Icons.Plus />}
            label="새 글 만들기"
            onClick={() => showArticle(null)}
          />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">글</div>
          <SbRow
            icon={<Icons.Folder />}
            label={[profile.blog_name, profile.author].filter(Boolean).join(" · ") || "내 블로그"}
            expanded
          />
          <ArticleGroup
            label="미발행"
            icon={<Icons.Doc />}
            statuses={UNPUBLISHED}
            query={search.term}
            defaultOpen
            onDelete={setDeleteTarget}
          />
          <ArticleGroup
            label="발행 완료"
            icon={<Icons.Send />}
            statuses={PUBLISHED}
            query={search.term}
            defaultOpen={false}
            onDelete={setDeleteTarget}
          />
          <SbRow
            indent={1}
            icon={<Icons.Tag />}
            label="참고자료"
            count={referenceCount > 0 ? referenceCount : undefined}
            onClick={() => showRunPanel("references")}
          />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">관리</div>
          <SbRow icon={<Icons.Layers />} label="대시보드" onClick={() => openPanel("dashboard")} />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">자동화</div>
          <SbRow icon={<Icons.Layers />} label="실행 이력" onClick={() => openPanel("runs")} />
          <SbRow icon={<Icons.Bot />} label="자료 조사원" onClick={() => openPanel("librarians")} />
          <SbRow icon={<Icons.Sparkle />} label="글 작성 단계" onClick={() => openPanel("stages")} />
          <SbRow icon={<Icons.Beaker />} label="자동 검증 항목" onClick={() => openPanel("checks")} />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">설정</div>
          <SbRow icon={<Icons.Hash />} label="글쓰기 규칙" onClick={() => openPanel("style-guide")} />
          <SbRow icon={<Icons.Globe />} label="Tistory 연결" onClick={() => openPanel("tistory")} />
          <SbRow icon={<Icons.CheckCircle />} label="시스템 상태" onClick={() => openPanel("health")} />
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
        <div className="sb-foot-text">
          <div className="sb-foot-name">{profile.author || "이름 미설정"}</div>
          <div className="sb-foot-sub">{profile.blog_url.replace(/^https?:\/\//, "") || "블로그 주소 미설정"}</div>
        </div>
      </div>
    </>
  );
}
