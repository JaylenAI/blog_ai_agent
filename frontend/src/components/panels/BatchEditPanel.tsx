import { useState } from "react";
import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { ARTICLE_STATUS, EDITABLE_STATUSES } from "../../constants/article-status";
import { ARTICLE_LIST } from "../../constants/ui";
import { useArticleList } from "../../hooks/use-article-list";
import { useSearchText } from "../../hooks/use-search-text";
import { reloadArticle } from "../../services/article-actions";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useToastStore } from "../../stores/toast-store";
import type { BatchUpdateRequest } from "../../types/settings";
import { ArticleListNotice } from "../common/ArticleListNotice";
import { Pager } from "../common/Pager";

export function BatchEditPanel() {
  const addToast = useToastStore((s) => s.addToast);
  const markArticlesChanged = useArticleStore((s) => s.markArticlesChanged);
  const search = useSearchText();
  const [position, setPosition] = useState({ term: "", page: 1 });
  const page = position.term === search.term ? position.page : 1;
  const list = useArticleList({ q: search.term, page, limit: ARTICLE_LIST.BATCH_LIMIT });
  const items = list.data?.items ?? [];
  // 고른 글은 쪽을 넘기거나 다시 검색해도 그대로 남는다.
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const hasChange = Boolean(category.trim() || tags.trim() || status);

  const toggleSelect = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const allOnPage = items.length > 0 && items.every((a) => selected.has(a.id));
  const togglePage = () => {
    const next = new Set(selected);
    for (const { id } of items) {
      if (allOnPage) next.delete(id);
      else next.add(id);
    }
    setSelected(next);
  };

  const handleApply = async () => {
    setSaving(true);
    try {
      const request: BatchUpdateRequest = { article_ids: [...selected] };
      if (category.trim()) request.category = category.trim();
      if (tags.trim()) request.tags = tags.split(",").map((t) => t.trim()).filter(Boolean);
      if (status) request.status = status;

      const { data } = await api.settings.batchUpdate(request);
      const left = [
        [data?.not_found.length ?? 0, "이미 지워져 고치지 못했습니다"],
        [data?.being_written.length ?? 0, "만들고 있거나 검수를 기다려 고치지 않았습니다"],
      ] as const;
      const reasons = left.filter(([count]) => count > 0).map(([count, why]) => `${count}개는 ${why}`);
      addToast({
        type: reasons.length > 0 ? "info" : "success",
        message: [`글 ${data?.updated ?? 0}개를 고쳤습니다`, ...reasons].join(". "),
      });
      const opened = useArticleStore.getState().activeArticle?.id;
      if (opened !== undefined && selected.has(opened)) {
        await reloadArticle(opened).catch(() => undefined);
      }
      markArticlesChanged();
      setSelected(new Set());
    } catch (err) {
      const reason = reasonOf(err);
      addToast({ type: "error", message: `일괄 편집 실패: ${reason}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-form">
      <input
        {...search.inputProps}
        className="settings-input"
        placeholder="제목과 본문 검색"
        aria-label="글 검색"
      />
      <div className="batch-select-header">
        <label>
          <input
            type="checkbox"
            checked={allOnPage}
            disabled={items.length === 0}
            onChange={togglePage}
          />
          {" "}이 쪽 모두 선택
        </label>
        {selected.size > 0 && (
          <button className="link-btn" onClick={() => setSelected(new Set())}>
            {selected.size.toLocaleString()}편 선택 해제
          </button>
        )}
      </div>

      <ArticleListNotice
        list={list}
        searching={search.term !== ""}
        empty={search.term !== "" ? "찾은 글이 없습니다" : "아직 만든 글이 없습니다"}
      />
      <div className="batch-list" aria-busy={list.loading}>
        {items.map((a) => (
          <label key={a.id} className="batch-item">
            <input
              type="checkbox"
              checked={selected.has(a.id)}
              onChange={() => toggleSelect(a.id)}
            />
            <span className="batch-item-title">
              {articleTitle(a)}
            </span>
          </label>
        ))}
      </div>

      <Pager
        page={page}
        total={list.data?.total ?? 0}
        limit={ARTICLE_LIST.BATCH_LIMIT}
        onChange={(next) => setPosition({ term: search.term, page: next })}
      />

      {selected.size > 0 && (
        <div className="batch-fields">
          <div className="settings-group">
            <label className="settings-label">카테고리 변경</label>
            <input
              className="settings-input"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="새 카테고리 (비우면 변경 안 함)"
            />
          </div>
          <div className="settings-group">
            <label className="settings-label">태그 변경</label>
            <input
              className="settings-input"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="태그1, 태그2 (비우면 변경 안 함)"
            />
          </div>
          <div className="settings-group">
            <label className="settings-label">상태 변경</label>
            <select
              className="settings-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">변경 안 함</option>
              {EDITABLE_STATUSES.map((s) => (
                <option key={s} value={s}>{ARTICLE_STATUS[s].label}</option>
              ))}
            </select>
          </div>
          <button
            className="settings-save"
            onClick={handleApply}
            disabled={saving || !hasChange}
          >
            {saving ? "적용 중..." : `${selected.size.toLocaleString()}개 아티클에 적용`}
          </button>
        </div>
      )}
    </div>
  );
}
