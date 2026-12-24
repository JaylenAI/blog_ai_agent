import { useState } from "react";
import { usePublishKit } from "../../hooks/use-publish-kit";
import type { PublishKit } from "../../types/publish";
import { Dialog, DialogHeader } from "../common/Dialog";
import { ErrorState } from "../common/ErrorState";
import { Icons } from "../common/Icons";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { tabPanelProps, Tabs, type TabItem } from "../common/Tabs";
import { PublicationBar } from "./PublicationBar";
import { HtmlTab } from "./tabs/HtmlTab";
import { ImagesTab } from "./tabs/ImagesTab";
import { MarkdownTab } from "./tabs/MarkdownTab";
import { MetaTab } from "./tabs/MetaTab";
import { ReferencesTab } from "./tabs/ReferencesTab";

type Tab = "markdown" | "html" | "meta" | "references" | "images";

const PANEL_ID = "publish-kit";

const TABS: readonly (Omit<TabItem<Tab>, "badge"> & { count?: (kit: PublishKit) => number })[] = [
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
  const { kit, error, drawingsReady, failedDrawings, applyArticle, reload } = usePublishKit(articleId);
  const [tab, setTab] = useState<Tab>("markdown");

  const tabs = TABS.map(({ count, ...item }) => ({ ...item, badge: (kit && count?.(kit)) || undefined }));

  const renderTab = (loaded: PublishKit) => {
    switch (tab) {
      case "markdown":
        return <MarkdownTab kit={loaded} articleId={articleId} />;
      case "html":
        return (
          <HtmlTab
            articleId={articleId}
            hasContent={Boolean(loaded.markdown)}
            drawingsReady={drawingsReady}
            failedDrawings={failedDrawings}
          />
        );
      case "meta":
        return <MetaTab kit={loaded} articleId={articleId} onChange={applyArticle} />;
      case "references":
        return <ReferencesTab references={loaded.references} />;
      case "images":
        return <ImagesTab kit={loaded} />;
    }
  };

  return (
    <Dialog size="xl" className="dialog-tall" onClose={onClose}>
      <DialogHeader
        lead={<Icons.Send s={16} />}
        note={kit && `${kit.title} · ${kit.word_count.toLocaleString()}자`}
      >
        발행 준비
      </DialogHeader>
      <div className="dialog-tabs">
        <Tabs label="발행 준비" panelId={PANEL_ID} items={tabs} value={tab} onChange={setTab} />
      </div>
      <div className="dialog-body pk-body" key={tab} {...tabPanelProps(PANEL_ID, tab)}>
        {kit ? (
          renderTab(kit)
        ) : error ? (
          <ErrorState message={`발행에 쓸 내용을 불러오지 못했습니다: ${error}`} onRetry={reload} />
        ) : (
          <LoadingSpinner message="발행에 쓸 내용을 불러오는 중..." />
        )}
      </div>
      {kit?.markdown && (
        <PublicationBar articleId={articleId} kit={kit} onChange={applyArticle} />
      )}
    </Dialog>
  );
}
