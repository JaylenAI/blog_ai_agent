import { useState } from "react";
import type { PublishKit } from "../../../types/publish";
import { Icons } from "../../common/Icons";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../../editor/LazyMarkdownRenderer";
import type { CopyText } from "../copy-text";
import { EmptyState } from "../EmptyState";

export function MarkdownTab({
  kit,
  articleId,
  copyText,
}: {
  kit: PublishKit;
  articleId: number;
  copyText: CopyText;
}) {
  const [view, setView] = useState<"rendered" | "source">("rendered");

  if (!kit.markdown) {
    return (
      <EmptyState
        icon={<Icons.Doc s={28} w={1} />}
        title="마크다운 콘텐츠 없음"
        description="파이프라인을 실행하여 콘텐츠를 생성해 주세요."
      />
    );
  }

  return (
    <div className="pk-content-tab">
      <div className="pk-toolbar">
        <div className="pk-toolbar-left">
          <button
            className={`pk-view-btn ${view === "rendered" ? "active" : ""}`}
            onClick={() => setView("rendered")}
          >
            렌더링
          </button>
          <button
            className={`pk-view-btn ${view === "source" ? "active" : ""}`}
            onClick={() => setView("source")}
          >
            원본
          </button>
        </div>
        <button
          className="pk-copy-btn"
          onClick={() => copyText(kit.markdown!, "Markdown")}
        >
          <Icons.Share s={13} /> 복사
        </button>
      </div>
      <div className="pk-scroll">
        {view === "rendered" ? (
          <div className="pk-markdown-render">
            <MarkdownRenderer content={kit.markdown} articleId={articleId} />
          </div>
        ) : (
          <pre className="pk-source">{kit.markdown}</pre>
        )}
      </div>
    </div>
  );
}
