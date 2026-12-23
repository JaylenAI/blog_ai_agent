import { useState } from "react";
import type { PublishKit } from "../../../types/publish";
import { CopyButton } from "../../common/CopyButton";
import { EmptyState } from "../../common/EmptyState";
import { Icons } from "../../common/Icons";
import { Segmented, type SegmentedOption } from "../../common/Segmented";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../../editor/LazyMarkdownRenderer";

type MarkdownView = "rendered" | "source";

const VIEWS: readonly SegmentedOption<MarkdownView>[] = [
  { id: "rendered", label: "렌더링" },
  { id: "source", label: "원본" },
];

export function MarkdownTab({ kit, articleId }: { kit: PublishKit; articleId: number }) {
  const [view, setView] = useState<MarkdownView>("rendered");

  if (!kit.markdown) {
    return (
      <EmptyState
        icon={<Icons.Doc s={28} w={1} />}
        description="글을 끝까지 만들면 여기에서 복사할 수 있습니다."
      >
        아직 본문이 없습니다
      </EmptyState>
    );
  }

  return (
    <>
      <div className="pk-toolbar">
        <div className="pk-toolbar-left">
          <Segmented label="보기" options={VIEWS} value={view} onChange={setView} />
        </div>
        <CopyButton text={kit.markdown} name="Markdown">
          복사
        </CopyButton>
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
