import { useCallback, useMemo } from "react";
import { api } from "../../api/client";
import { dataOf } from "../../api/response";
import { useLoaded } from "../../hooks/use-loaded";
import { useSourceLabel } from "../../hooks/use-pipeline-guide";
import { lastEvent } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import type { ReferenceItem } from "../../types/publish";
import { Badge } from "../common/Badge";
import { EmptyState } from "../common/EmptyState";
import { Icons } from "../common/Icons";
import { LoadedView } from "../common/LoadedView";

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function relevanceClass(score: number): string {
  if (score >= 5) return "r5";
  return score >= 4 ? "r4" : "r3";
}

export function ReferencesTab() {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const { events } = useActiveRun();
  // 방금 모은 자료는 서버에 다시 묻지 않고 보여 준다.
  const live = useMemo(() => {
    const researched = lastEvent(
      events,
      (e) => e.event_type === "stage_complete" && e.stage === "researcher",
    );
    return (researched?.data?.references ?? []) as readonly ReferenceItem[];
  }, [events]);

  if (articleId === undefined) return <EmptyState>글을 열면 모은 자료가 보입니다</EmptyState>;
  if (live.length > 0) return <ReferenceList references={live} />;
  return <SavedReferences key={articleId} articleId={articleId} />;
}

function SavedReferences({ articleId }: { articleId: number }) {
  const load = useCallback(() => dataOf(api.articles.getReferences(articleId)), [articleId]);
  return (
    <LoadedView loaded={useLoaded(load)} what="모은 자료를">
      {(references) =>
        references.length === 0 ? (
          <EmptyState>아직 모은 자료가 없습니다</EmptyState>
        ) : (
          <ReferenceList references={references} />
        )
      }
    </LoadedView>
  );
}

function ReferenceList({ references }: { references: readonly ReferenceItem[] }) {
  const sourceLabel = useSourceLabel();
  return (
    <div>
      <p className="ref-summary">
        모은 자료 <strong>{references.length}건</strong>
      </p>
      {references.map((reference) => {
        const score = Math.round(reference.relevance_score * 5);
        const source = sourceLabel(reference.source_type);
        return (
          <a
            key={reference.url}
            className="ref-row"
            href={reference.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className={`ref-rel ${relevanceClass(score)}`}>{score}</div>
            <div className="ref-body">
              <div className="ref-title">{reference.title}</div>
              <div className="ref-source">
                {source && <Badge>{source}</Badge>}
                <span>{safeHostname(reference.url)}</span>
                <Icons.ExternalLink s={10} />
              </div>
            </div>
          </a>
        );
      })}
    </div>
  );
}
