import { useCallback, useEffect, useState } from "react";
import type { PublishKit } from "../../../types/publish";
import { ARTICLE_STATUS } from "../../../constants/article-status";
import { Button, IconButton } from "../../common/Button";
import { Icons } from "../../common/Icons";
import type { CopyText } from "../copy-text";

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
    <div className="pk-scroll">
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
        value={ARTICLE_STATUS[kit.status].label}
      />

      <div className="pk-meta-tags">
        <div className="pk-meta-tags-label">태그 편집</div>
        <div className="pk-meta-tags-add">
          <input
            className="input"
            type="text"
            aria-label="새 태그"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addTag(); }}
            placeholder="새 태그 입력"
          />
          <Button onClick={addTag} disabled={!newTag.trim()}>
            추가
          </Button>
        </div>
        <div className="pk-meta-tags-list">
          {localTags.map((tag) => (
            <span key={tag} className="pk-tag-chip">
              {tag}
              <IconButton
                size="xs"
                label={`${tag} 태그 삭제`}
                title="삭제"
                onClick={() => removeTag(tag)}
              >
                <Icons.X s={10} w={2} />
              </IconButton>
            </span>
          ))}
        </div>
      </div>

      <div className="pk-meta-actions">
        <Button
          icon={<Icons.Share s={13} />}
          onClick={() =>
            copyText(
              `제목: ${kit.title}\n카테고리: ${kit.category}\n태그: ${tagsText}`,
              "메타 정보 전체",
            )
          }
        >
          메타 정보 전체 복사
        </Button>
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
        <IconButton size="xs" label={`${label} 복사`} title="복사" onClick={onCopy}>
          <Icons.Share s={12} />
        </IconButton>
      )}
    </div>
  );
}
