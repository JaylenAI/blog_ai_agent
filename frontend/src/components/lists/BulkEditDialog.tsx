import { useState, type FormEvent } from "react";
import { ARTICLE_STATUS, EDITABLE_STATUSES } from "../../constants/article-status";
import { editArticles } from "../../services/bulk-edit";
import { parseTags } from "../../services/tags";
import type { ArticleStatus } from "../../types/article";
import type { BatchUpdateRequest } from "../../types/settings";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { SelectField, TextField } from "../common/Field";

const STATUS_OPTIONS: readonly { value: ArticleStatus | ""; label: string }[] = [
  { value: "", label: "바꾸지 않음" },
  ...EDITABLE_STATUSES.map((status) => ({ value: status, label: ARTICLE_STATUS[status].label })),
];

interface BulkEditDialogProps {
  articleIds: number[];
  onClose: () => void;
  /** 모두 고치고 나서. */
  onDone: () => void;
}

/** 고른 글의 카테고리 · 태그 · 상태를 한꺼번에 바꾼다. 비워 둔 칸은 건드리지 않는다. */
export function BulkEditDialog({ articleIds, onClose, onDone }: BulkEditDialogProps) {
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState<ArticleStatus | "">("");
  const [saving, setSaving] = useState(false);

  const changes: Omit<BatchUpdateRequest, "article_ids"> = {};
  const tagList = parseTags(tags);
  if (category.trim()) changes.category = category.trim();
  if (tagList.length > 0) changes.tags = tagList;
  if (status) changes.status = status;
  const changed = Object.keys(changes).length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const done = await editArticles({ article_ids: articleIds, ...changes });
    setSaving(false);
    if (done) onDone();
  };

  return (
    <Dialog size="sm" onClose={onClose}>
      <DialogHeader>글 {articleIds.length.toLocaleString()}편 고치기</DialogHeader>
      <form className="dialog-form" onSubmit={(e) => void submit(e)}>
        <div className="dialog-body form">
          <p className="field-hint">비워 둔 칸은 바꾸지 않습니다.</p>
          <TextField label="카테고리" value={category} onChange={setCategory} placeholder="새 카테고리" />
          <TextField
            label="태그"
            value={tags}
            onChange={setTags}
            placeholder="태그1, 태그2 (있던 태그를 모두 바꿉니다)"
          />
          <SelectField label="상태" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        </div>
        <div className="dialog-foot">
          <Button onClick={onClose}>취소</Button>
          <Button tone="primary" type="submit" busy={saving} disabled={!changed}>
            {saving ? "고치는 중" : "고치기"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
