import { useState } from "react";
import { PUBLISHED, UNPUBLISHED } from "../../constants/article-status";
import { LIST_VIEWS } from "../../constants/views";
import { useSearchText } from "../../hooks/use-search-text";
import { showArticle } from "../../services/article-actions";
import { openLibrary, openRuns } from "../../services/lists";
import { articlePlace } from "../../services/place";
import { useArticleStore } from "../../stores/article-store";
import { EMPTY_LIBRARY_FILTER, EMPTY_RUN_FILTER } from "../../stores/list-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { initialsOf, useProfileStore } from "../../stores/profile-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { DeleteArticleDialog } from "../common/DeleteArticleDialog";
import { DialogClose } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { ArticleGroup } from "./sidebar/ArticleGroup";
import { SbRow } from "./sidebar/SbRow";

export function Sidebar() {
  const openPanel = useUIStore((s) => s.setSidebarPanel);
  const showRunPanel = useUIStore((s) => s.showRunPanel);
  const profile = useProfileStore((s) => s.profile);
  const view = useArticleStore((s) => s.view);
  const { events } = useActiveRun();
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const search = useSearchText(query, setQuery);
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const unread = useNotificationStore((s) => s.notifications.filter((n) => !n.read).length);

  const toggleSearch = () => {
    if (showSearch) search.clear();
    setShowSearch(!showSearch);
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
              className="input sb-search"
              placeholder="제목과 본문 검색"
              aria-label="글 검색"
              autoFocus
            />
          )}
          <SbRow
            icon={<Icons.Inbox />}
            label="알림"
            count={unread > 0 ? unread : undefined}
            bump
            onClick={() => openPanel("notifications")}
          />
          <SbRow
            icon={<Icons.Plus />}
            label="새 글 만들기"
            place={articlePlace(null)}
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
            groups={UNPUBLISHED}
            query={query}
            defaultOpen
            onDelete={setDeleteTarget}
          />
          <ArticleGroup
            label="발행 완료"
            icon={<Icons.Send />}
            groups={PUBLISHED}
            query={query}
            defaultOpen={false}
            onDelete={setDeleteTarget}
          />
          {view === "write" && (
            <SbRow
              indent={1}
              icon={<Icons.Tag />}
              label="참고자료"
              count={referenceCount > 0 ? referenceCount : undefined}
              onClick={() => showRunPanel("references")}
            />
          )}
        </div>

        <div className="sb-section">
          <div className="sb-section-title">관리</div>
          <SbRow
            icon={<Icons.Folder />}
            label={LIST_VIEWS.library}
            active={view === "library"}
            place={{ view: "library", filter: EMPTY_LIBRARY_FILTER, panel: null }}
            onClick={() => openLibrary()}
          />
          <SbRow
            icon={<Icons.Layers />}
            label={LIST_VIEWS.runs}
            active={view === "runs"}
            place={{ view: "runs", filter: EMPTY_RUN_FILTER, panel: null }}
            onClick={() => openRuns()}
          />
        </div>

        <div className="sb-section">
          <div className="sb-section-title">자동화</div>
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

      <DeleteArticleDialog article={deleteTarget} onClose={() => setDeleteTarget(null)} />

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
