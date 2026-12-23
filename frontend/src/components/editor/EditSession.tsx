import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { isDialogOpen } from "../../stores/dialog-store";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { ConfirmModal } from "../common/ConfirmModal";
import { Icons } from "../common/Icons";
import { MarkdownEditor } from "./MarkdownEditor";

interface EditSessionProps {
  article: Article;
  saved: string;
  draft: string;
}

/** 본문 편집. 화면을 모두 쓰고, 저장하거나 버릴 때까지 초안을 지킨다. */
export function EditSession({ article, saved, draft }: EditSessionProps) {
  const setEditDraft = useUIStore((s) => s.setEditDraft);
  const discardEditDraft = useUIStore((s) => s.discardEditDraft);
  const setArticleContent = useArticleStore((s) => s.setArticleContent);
  const addToast = useToastStore((s) => s.addToast);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirty = draft !== saved;

  const close = useCallback(() => discardEditDraft(article.id), [article.id, discardEditDraft]);

  const cancel = useCallback(() => {
    if (dirty) setConfirming(true);
    else close();
  }, [dirty, close]);

  const save = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await api.articles.updateContent(article.id, draft);
      if (!res.success) throw new Error(res.error ?? "서버가 저장을 거부했습니다");
      // 저장하는 동안 다른 글로 옮겼으면 그 글의 본문을 덮지 않는다.
      if (useArticleStore.getState().activeArticle?.id === article.id) setArticleContent(draft);
      close();
      addToast({ type: "success", message: "저장 완료" });
    } catch (err) {
      addToast({ type: "error", message: `저장 실패: ${reasonOf(err)}` });
    } finally {
      setSaving(false);
    }
  }, [saving, article.id, draft, setArticleContent, close, addToast]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || isDialogOpen()) return;
      if (e.key === "Escape") {
        // 막지 않으면 같은 키 입력이 방금 띄운 확인 창까지 닫는다.
        e.preventDefault();
        cancel();
      }
      if (e.key === "s" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cancel, save]);

  return (
    <section className="edit-session" aria-label="본문 편집">
      <div className="edit-bar">
        <h1 className="edit-title">{articleTitle(article)}</h1>
        <button type="button" className="btn subtle" onClick={cancel} aria-label="편집 취소">
          취소
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => void save()}
          disabled={saving}
          title="Ctrl+S"
        >
          <Icons.Check s={12} w={2} />
          {saving ? "저장 중..." : "저장"}
        </button>
      </div>
      <MarkdownEditor
        value={draft}
        onChange={(value) => setEditDraft(article.id, value)}
        articleId={article.id}
      />
      {confirming && (
        <ConfirmModal
          title="편집 취소"
          message="저장하지 않은 수정 내용이 있습니다. 버리고 편집을 끝낼까요?"
          confirmLabel="버리기"
          cancelLabel="계속 편집"
          variant="danger"
          onConfirm={close}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
