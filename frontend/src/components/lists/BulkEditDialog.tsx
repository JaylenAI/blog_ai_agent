import { useId, useState, type FormEvent } from "react";
import { ARTICLE_STATUS, EDITABLE_STATUSES } from "../../constants/article-status";
import { editArticles } from "../../services/bulk-edit";
import type { BatchUpdateRequest } from "../../types/settings";
import { Dialog, DialogHeader } from "../common/Dialog";

interface BulkEditDialogProps {
  articleIds: number[];
  onClose: () => void;
  /** 모두 고치고 나서. */
  onDone: () => void;
}

/** 고른 글의 카테고리 · 태그 · 상태를 한꺼번에 바꾼다. 비워 둔 칸은 건드리지 않는다. */
export function BulkEditDialog({ articleIds, onClose, onDone }: BulkEditDialogProps) {
  const id = useId();
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const changes: Omit<BatchUpdateRequest, "article_ids"> = {};
  const tagList = tags.split(",").map((tag) => tag.trim()).filter(Boolean);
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
        <div className="dialog-body settings-form">
          <p className="settings-hint">비워 둔 칸은 바꾸지 않습니다.</p>
          <div className="settings-group">
            <label className="settings-label" htmlFor={`${id}-category`}>카테고리</label>
            <input
              id={`${id}-category`}
              className="settings-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="새 카테고리"
            />
          </div>
          <div className="settings-group">
            <label className="settings-label" htmlFor={`${id}-tags`}>태그</label>
            <input
              id={`${id}-tags`}
              className="settings-input"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="태그1, 태그2 (있던 태그를 모두 바꿉니다)"
            />
          </div>
          <div className="settings-group">
            <label className="settings-label" htmlFor={`${id}-status`}>상태</label>
            <select
              id={`${id}-status`}
              className="settings-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">바꾸지 않음</option>
              {EDITABLE_STATUSES.map((one) => (
                <option key={one} value={one}>{ARTICLE_STATUS[one].label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn subtle" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn primary" disabled={saving || !changed}>
            {saving ? "고치는 중..." : "고치기"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
