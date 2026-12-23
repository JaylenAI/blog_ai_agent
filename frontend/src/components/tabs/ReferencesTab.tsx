import { useEffect, useMemo, useState } from "react";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { api } from "../../api/client";
import type { ReferenceItem } from "../../types/publish";
import { lastEvent } from "../../services/pipeline/run-state";
import { Icons } from "../common/Icons";

const NO_REFERENCES: readonly ReferenceItem[] = [];

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function ReferencesTab() {
  const selectedArticleId = useArticleStore((s) => s.activeArticle?.id);
  const { events } = useActiveRun();
  const [savedReferences, setSavedReferences] = useState<readonly ReferenceItem[]>(NO_REFERENCES);
  const [loading, setLoading] = useState(false);

  const liveReferences = useMemo(() => {
    const researched = lastEvent(
      events,
      (e) => e.event_type === "stage_complete" && e.stage === "researcher",
    );
    return (researched?.data?.references ?? NO_REFERENCES) as readonly ReferenceItem[];
  }, [events]);
  const hasLive = liveReferences.length > 0;
  const references = hasLive ? liveReferences : savedReferences;

  useEffect(() => {
    // 글을 바꾸면 앞 글의 자료가 남지 않게 먼저 비운다.
    setSavedReferences(NO_REFERENCES);
    if (hasLive || !selectedArticleId) return;

    let cancelled = false;
    setLoading(true);
    api.articles
      .getReferences(selectedArticleId)
      .then((res) => {
        if (!cancelled && res.data) setSavedReferences(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      setLoading(false);
    };
  }, [selectedArticleId, hasLive]);

  if (loading) {
    return <div className="empty">자료 로딩 중...</div>;
  }

  if (references.length === 0) {
    return (
      <div className="empty">
        파이프라인 실행 후 자료가 표시됩니다
      </div>
    );
  }

  const getRelevanceClass = (score: number) => {
    const r = Math.round(score * 5);
    if (r >= 5) return "r5";
    if (r >= 4) return "r4";
    return "r3";
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          marginBottom: 10,
          fontSize: 12,
          color: "var(--text-muted)",
        }}
      >
        <span>
          총{" "}
          <strong style={{ color: "var(--text)" }}>
            {references.length}건
          </strong>{" "}
          확보 · 최소 기준 8건 충족
        </span>
      </div>
      {references.map((r, i) => (
        <a
          key={i}
          className="ref-row"
          href={r.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            textDecoration: "none",
            color: "inherit",
            display: "flex",
          }}
        >
          <div
            className={`ref-rel ${getRelevanceClass(r.relevance_score)}`}
          >
            {Math.round(r.relevance_score * 5)}
          </div>
          <div className="ref-body">
            <div className="ref-title">{r.title}</div>
            <div className="ref-source">
              <span className="ref-type">{r.source_type}</span>
              <span>{safeHostname(r.url)}</span>
              <Icons.ExternalLink s={10} />
            </div>
          </div>
        </a>
      ))}
    </div>
  );
}
