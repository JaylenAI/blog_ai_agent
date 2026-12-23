import { useCallback, useEffect, useState } from "react";
import { saveContent } from "../../services/article-content";
import { MOD_KEY } from "../../services/shortcut";
import { articleTitle } from "../../stores/article-store";
import { isDialogOpen } from "../../stores/dialog-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { Icons } from "../common/Icons";
import { Presence } from "../common/Presence";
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
    const done = await saveContent(article.id, draft);
    setSaving(false);
    // 저장하는 사이에 더 쓴 것이 있으면 편집기를 닫지 않는다.
    if (done && useUIStore.getState().editDrafts[article.id] === draft) close();
  }, [saving, article.id, draft, close]);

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
        <Button onClick={cancel} aria-label="편집 취소">
          취소
        </Button>
        <Button
          tone="primary"
          icon={<Icons.Check s={12} w={2} />}
          onClick={() => void save()}
          busy={saving}
          tip={`${MOD_KEY} S`}
        >
          저장
        </Button>
      </div>
      <MarkdownEditor
        value={draft}
        onChange={(value) => setEditDraft(article.id, value)}
        articleId={article.id}
      />
      <Presence>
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
      </Presence>
    </section>
  );
}
