import type { ReferenceItem } from "../../../types/publish";
import { Icons } from "../../common/Icons";
import type { CopyText } from "../copy-text";
import { EmptyState } from "../EmptyState";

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
        title="참고자료 없음"
        description="파이프라인 실행 시 자동으로 수집됩니다."
      />
    );
  }

  const grouped = references.reduce<Record<string, ReferenceItem[]>>((acc, ref) => {
    const key = ref.source_type || "other";
    return { ...acc, [key]: [...(acc[key] ?? []), ref] };
  }, {});

  return (
    <div className="pk-references-tab">
      <div className="pk-ref-summary">
        총 {references.length}건의 참고자료
        <button
          className="pk-copy-btn"
          onClick={() => {
            const text = references
              .map((r) => `- [${r.title}](${r.url})\n  ${r.summary}`)
              .join("\n\n");
            copyText(text, "참고자료 전체");
          }}
        >
          <Icons.Share s={13} /> 전체 복사
        </button>
      </div>
      {Object.entries(grouped).map(([type, refs]) => (
        <div key={type} className="pk-ref-group">
          <div className="pk-ref-group-title">
            {SOURCE_LABELS[type] ?? type}
            <span className="pk-tab-badge">{refs.length}</span>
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
                <span className="pk-ref-score">
                  {Math.round(ref.relevance_score * 100)}%
                </span>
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
