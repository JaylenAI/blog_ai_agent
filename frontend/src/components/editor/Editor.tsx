import type { StageKey } from "../../constants/pipeline-stages";
import { isBusy, outlineOf } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun, usePipelineStore } from "../../stores/pipeline-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { ArticleHeader } from "./ArticleHeader";
import { DraftStart } from "./DraftStart";
import { EditSession } from "./EditSession";
import { KeptDraftNotice } from "./KeptDraftNotice";
import { LazyMarkdownRenderer as MarkdownRenderer } from "./LazyMarkdownRenderer";
import { SectionIndex } from "./SectionIndex";
import { GeneratingSections, QueuedSections } from "./SectionProgress";

const EARLY_STAGES: ReadonlySet<StageKey> = new Set(["router", "researcher", "outliner", "gate_one"]);

/** 연 글. 고치는 중이면 편집기가, 아니면 본문이나 만드는 과정이 보인다. */
export function Editor({ article }: { article: Article }) {
  const run = useActiveRun();
  // 실행한 적이 없다는 것을 서버에 확인한 글.
  const neverRun = usePipelineStore((s) => s.runs[article.id]?.stage === null);
  const content = useArticleStore((s) => s.articleContent);
  const draft = useUIStore((s) => s.editDrafts[article.id]);

  if (draft !== undefined) {
    return <EditSession key={article.id} article={article} saved={content ?? ""} draft={draft} />;
  }

  const outline = outlineOf(run)?.sections ?? [];
  const early = run.stage !== null && EARLY_STAGES.has(run.stage) && run.status !== "cancelled";
  return (
    <div className="editor">
      <div className="cover" />
      <ArticleHeader article={article} />
      {content ? (
        <>
          <KeptDraftNotice key={article.id} articleId={article.id} content={content} />
          <div className="article-body">
            <SectionIndex content={content} />
            <MarkdownRenderer content={content} articleId={article.id} />
          </div>
        </>
      ) : neverRun ? (
        <DraftStart article={article} />
      ) : early ? (
        <QueuedSections outline={outline} />
      ) : (
        <GeneratingSections outline={outline} progress={run.sectionProgress} running={isBusy(run)} />
      )}
    </div>
  );
}
