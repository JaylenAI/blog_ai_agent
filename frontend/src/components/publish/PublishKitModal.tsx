import { useCallback, useEffect, useState } from "react";
import { usePublishKit } from "../../hooks/use-publish-kit";
import { useToastStore } from "../../stores/toast-store";
import type { PublishKit } from "../../types/publish";
import { Icons } from "../common/Icons";
import type { CopyText } from "./copy-text";
import { PublicationBar } from "./PublicationBar";
import { HtmlTab } from "./tabs/HtmlTab";
import { ImagesTab } from "./tabs/ImagesTab";
import { MarkdownTab } from "./tabs/MarkdownTab";
import { MetaTab } from "./tabs/MetaTab";
import { ReferencesTab } from "./tabs/ReferencesTab";

type Tab = "markdown" | "html" | "meta" | "references" | "images";

const TABS: {
  id: Tab;
  label: string;
  icon: React.ReactNode;
  count?: (kit: PublishKit) => number;
}[] = [
  { id: "markdown", label: "Markdown", icon: <Icons.Doc s={14} /> },
  { id: "html", label: "HTML", icon: <Icons.Hash s={14} /> },
  { id: "meta", label: "메타 정보", icon: <Icons.Tag s={14} /> },
  {
    id: "references",
    label: "참고자료",
    icon: <Icons.ExternalLink s={14} />,
    count: (kit) => kit.references.length,
  },
  {
    id: "images",
    label: "이미지",
    icon: <Icons.Eye s={14} />,
    count: (kit) => kit.images.length + kit.diagrams.length,
  },
];

interface Props {
  articleId: number;
  onClose: () => void;
}

export function PublishKitModal({ articleId, onClose }: Props) {
  const { kit, error, drawingsReady, failedDrawings, applyArticle } = usePublishKit(articleId);
  const [tab, setTab] = useState<Tab>("markdown");
  const addToast = useToastStore((s) => s.addToast);

  const copyText = useCallback<CopyText>(
    async (text, label) => {
      try {
        await navigator.clipboard.writeText(text);
        addToast({ type: "success", message: `${label} 복사 완료` });
      } catch {
        addToast({ type: "error", message: "클립보드 복사 실패" });
      }
    },
    [addToast],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const renderTab = (loaded: PublishKit) => {
    switch (tab) {
      case "markdown":
        return <MarkdownTab kit={loaded} articleId={articleId} copyText={copyText} />;
      case "html":
        return (
          <HtmlTab
            articleId={articleId}
            hasContent={Boolean(loaded.markdown)}
            drawingsReady={drawingsReady}
            failedDrawings={failedDrawings}
            copyText={copyText}
          />
        );
      case "meta":
        return <MetaTab kit={loaded} copyText={copyText} />;
      case "references":
        return <ReferencesTab references={loaded.references} copyText={copyText} />;
      case "images":
        return <ImagesTab kit={loaded} copyText={copyText} />;
    }
  };

  return (
    <div className="pk-overlay" onClick={onClose}>
      <div
        className="pk-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pk-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pk-header">
          <div className="pk-header-left">
            <Icons.Send s={16} />
            <span className="pk-header-title" id="pk-modal-title">
              발행 준비
            </span>
            {kit && (
              <span className="pk-header-sub">
                {kit.title} · {kit.word_count.toLocaleString()}자
              </span>
            )}
          </div>
          <button className="pk-close" onClick={onClose} aria-label="닫기">
            <Icons.X s={16} />
          </button>
        </div>

        <div className="pk-tabs">
          {TABS.map(({ id, label, icon, count }) => {
            const badge = kit && count ? count(kit) : 0;
            return (
              <button
                key={id}
                className={`pk-tab ${tab === id ? "active" : ""}`}
                onClick={() => setTab(id)}
              >
                {icon}
                {label}
                {badge > 0 && <span className="pk-tab-badge">{badge}</span>}
              </button>
            );
          })}
        </div>

        <div className="pk-body">
          {kit ? (
            renderTab(kit)
          ) : error ? (
            <div className="pk-empty" role="alert">
              발행에 쓸 내용을 읽지 못했습니다. {error}
            </div>
          ) : (
            <div className="pk-empty">불러오는 중...</div>
          )}
        </div>

        {kit?.markdown && (
          <PublicationBar articleId={articleId} kit={kit} onChange={applyArticle} />
        )}
      </div>
    </div>
  );
}
