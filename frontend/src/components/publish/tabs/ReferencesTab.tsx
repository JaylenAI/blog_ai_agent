import type { ReferenceItem } from "../../../types/publish";
import { Badge } from "../../common/Badge";
import { Button } from "../../common/Button";
import { EmptyState } from "../../common/EmptyState";
import { Icons } from "../../common/Icons";
import type { CopyText } from "../copy-text";

const SOURCE_LABELS: Record<string, string> = {
  official: "공식",
  github: "GitHub",
  blog_en: "영문 블로그",
  blog_kr: "한국어 블로그",
};

export function ReferencesTab({
  references,
  copyText,
}: {
  references: ReferenceItem[];
  copyText: CopyText;
}) {
  if (references.length === 0) {
    return (
      <EmptyState
        icon={<Icons.ExternalLink s={28} w={1} />}
        description="글을 만들 때 자료 조사원이 모읍니다."
      >
        모은 자료가 없습니다
      </EmptyState>
    );
  }

  const grouped = references.reduce<Record<string, ReferenceItem[]>>((acc, ref) => {
    const key = ref.source_type || "other";
    return { ...acc, [key]: [...(acc[key] ?? []), ref] };
  }, {});

  return (
    <div className="pk-scroll">
      <div className="pk-ref-summary">
        총 {references.length}건의 참고자료
        <Button
          size="sm"
          icon={<Icons.Share s={13} />}
          onClick={() => {
            const text = references
              .map((r) => `- [${r.title}](${r.url})\n  ${r.summary}`)
              .join("\n\n");
            copyText(text, "참고자료 전체");
          }}
        >
          전체 복사
        </Button>
      </div>
      {Object.entries(grouped).map(([type, refs]) => (
        <div key={type} className="pk-ref-group">
          <div className="pk-ref-group-title">
            {SOURCE_LABELS[type] ?? type}
            <Badge>{refs.length}</Badge>
          </div>
          {refs.map((ref, i) => (
            <div key={`${ref.url}-${i}`} className="pk-ref-card">
              <div className="pk-ref-card-head">
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pk-ref-title"
                >
                  {ref.title}
                  <Icons.ExternalLink s={11} />
                </a>
                <Badge tone="accent">{Math.round(ref.relevance_score * 100)}%</Badge>
              </div>
              <p className="pk-ref-summary-text">{ref.summary}</p>
              <span className="pk-ref-url">{ref.url}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
