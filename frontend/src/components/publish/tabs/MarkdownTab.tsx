import { useState } from "react";
import type { PublishKit } from "../../../types/publish";
import { Icons } from "../../common/Icons";
import { Segmented, type SegmentedOption } from "../../common/Segmented";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../../editor/LazyMarkdownRenderer";
import type { CopyText } from "../copy-text";
import { EmptyState } from "../EmptyState";

type MarkdownView = "rendered" | "source";

const VIEWS: readonly SegmentedOption<MarkdownView>[] = [
  { id: "rendered", label: "렌더링" },
  { id: "source", label: "원본" },
];

export function MarkdownTab({
  kit,
  articleId,
  copyText,
}: {
  kit: PublishKit;
  articleId: number;
  copyText: CopyText;
}) {
  const [view, setView] = useState<MarkdownView>("rendered");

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
    <>
      <div className="pk-toolbar">
        <div className="pk-toolbar-left">
          <Segmented label="보기" options={VIEWS} value={view} onChange={setView} />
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
    </>
  );
}
