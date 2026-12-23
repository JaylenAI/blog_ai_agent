import { useCallback, useEffect, useState } from "react";
import type { PublishKit } from "../../../types/publish";
import { Icons } from "../../common/Icons";
import type { CopyText } from "../copy-text";

const STATUS_LABELS: Record<string, string> = {
  draft: "초안",
  researching: "자료 수집 중",
  generating: "생성 중",
  validating: "검증 중",
  published: "발행 완료",
};

export function MetaTab({
  kit,
  copyText,
}: {
  kit: PublishKit;
  copyText: CopyText;
}) {
  const [localTags, setLocalTags] = useState<string[]>(kit.tags);
  const [newTag, setNewTag] = useState("");

  useEffect(() => {
    setLocalTags(kit.tags);
  }, [kit.tags]);

  const addTag = useCallback(() => {
    const trimmed = newTag.trim();
    if (trimmed && !localTags.includes(trimmed)) {
      setLocalTags((prev) => [...prev, trimmed]);
      setNewTag("");
    }
  }, [newTag, localTags]);

  const removeTag = useCallback((tag: string) => {
    setLocalTags((prev) => prev.filter((t) => t !== tag));
  }, []);

  const tagsText = localTags.join(", ");

  return (
    <div className="pk-meta-tab">
      <MetaRow label="제목" value={kit.title} onCopy={() => copyText(kit.title, "제목")} />
      <MetaRow
        label="카테고리"
        value={kit.category || "미지정"}
        onCopy={() => copyText(kit.category, "카테고리")}
      />
      <MetaRow label="태그" value={tagsText} onCopy={() => copyText(tagsText, "태그")} />
      <MetaRow
        label="글자 수"
        value={`${kit.word_count.toLocaleString()}자`}
        onCopy={() => copyText(String(kit.word_count), "글자 수")}
      />
      <MetaRow
        label="상태"
        value={STATUS_LABELS[kit.status] ?? kit.status}
      />

      <div className="pk-meta-tags">
        <div className="pk-meta-tags-label">태그 편집</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
          <input
            className="settings-input"
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addTag(); }}
            placeholder="새 태그 입력"
            style={{ flex: 1, padding: "4px 8px", fontSize: 12 }}
          />
          <button
            className="pk-action-btn"
            onClick={addTag}
            disabled={!newTag.trim()}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            추가
          </button>
        </div>
        <div className="pk-meta-tags-list">
          {localTags.map((tag) => (
            <span
              key={tag}
              className="pk-tag-chip"
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              {tag}
              <button
                onClick={() => removeTag(tag)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-muted)",
                  padding: 0,
                  lineHeight: 1,
                }}
                aria-label={`${tag} 태그 삭제`}
              >
                <Icons.X s={10} w={2} />
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="pk-meta-actions">
        <button
          className="pk-action-btn"
          onClick={() =>
            copyText(
              `제목: ${kit.title}\n카테고리: ${kit.category}\n태그: ${tagsText}`,
              "메타 정보 전체",
            )
          }
        >
          <Icons.Share s={13} /> 메타 정보 전체 복사
        </button>
      </div>
    </div>
  );
}

function MetaRow({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy?: () => void;
}) {
  return (
    <div className="pk-meta-row">
      <span className="pk-meta-label">{label}</span>
      <span className="pk-meta-value">{value}</span>
      {onCopy && (
        <button className="pk-meta-copy" onClick={onCopy} title="복사">
          <Icons.Share s={12} />
        </button>
      )}
    </div>
  );
}
