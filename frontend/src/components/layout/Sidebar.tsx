import { useState } from "react";
import { PUBLISHED, UNPUBLISHED } from "../../constants/article-status";
import { QUICK_OPEN } from "../../constants/ui";
import { useSearchText } from "../../hooks/use-search-text";
import { foundReferences } from "../../services/pipeline/run-state";
import { MOD_KEY } from "../../services/shortcut";
import { useArticleStore } from "../../stores/article-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { initialsOf, useProfileStore } from "../../stores/profile-store";
import { useUIStore } from "../../stores/ui-store";
import { DialogClose } from "../common/Dialog";
import { Icons } from "../common/Icons";
import { NEW_ARTICLE, NOTIFICATIONS, SECTIONS } from "./destinations";
import { ArticleGroup } from "./sidebar/ArticleGroup";
import { SbRow } from "./sidebar/SbRow";

export function Sidebar() {
  const setQuickOpen = useUIStore((s) => s.setQuickOpen);
  const showRunPanel = useUIStore((s) => s.showRunPanel);
  const profile = useProfileStore((s) => s.profile);
  const view = useArticleStore((s) => s.view);
  const article = useArticleStore((s) => s.activeArticle);
  const run = useActiveRun();
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const search = useSearchText(query, setQuery);
  const unread = useNotificationStore((s) => s.notifications.filter((n) => !n.read).length);

  const toggleSearch = () => {
    if (showSearch) search.clear();
    setShowSearch(!showSearch);
  };

  const referenceCount = foundReferences(run) ?? article?.reference_count ?? 0;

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
          <SbRow
            icon={<Icons.Bolt />}
            label="빠른 이동"
            keys={`${MOD_KEY} ${QUICK_OPEN.KEY.toUpperCase()}`}
            onClick={() => setQuickOpen(true)}
          />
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
            icon={NOTIFICATIONS.icon}
            label={NOTIFICATIONS.label}
            count={unread > 0 ? unread : undefined}
            bump
            onClick={NOTIFICATIONS.open}
          />
          <SbRow
            icon={NEW_ARTICLE.icon}
            label={NEW_ARTICLE.label}
            place={NEW_ARTICLE.place}
            onClick={NEW_ARTICLE.open}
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
          />
          <ArticleGroup
            label="발행 완료"
            icon={<Icons.Send />}
            groups={PUBLISHED}
            query={query}
            defaultOpen={false}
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

        {SECTIONS.map(({ title, items }) => (
          <div key={title} className="sb-section">
            <div className="sb-section-title">{title}</div>
            {items.map(({ id, icon, label, place, open }) => (
              <SbRow
                key={id}
                icon={icon}
                label={label}
                active={view === id}
                place={place}
                onClick={open}
              />
            ))}
          </div>
        ))}
      </div>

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
