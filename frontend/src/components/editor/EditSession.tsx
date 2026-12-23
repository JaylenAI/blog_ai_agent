import { useCallback, useEffect, useRef, useState } from "react";
import { reasonOf } from "../../api/errors";
import { saveContent } from "../../services/article-content";
import { forgetDraft, keepDraft } from "../../services/drafts";
import { MOD_KEY } from "../../services/shortcut";
import { articleTitle } from "../../stores/article-store";
import { isDialogOpen } from "../../stores/dialog-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { Button } from "../common/Button";
import { MarkdownEditor } from "./MarkdownEditor";
import { SaveStatus, type SaveState } from "./SaveStatus";

interface EditSessionProps {
  article: Article;
  saved: string;
  draft: string;
}

/** 본문 편집. 화면을 모두 쓴다. 저장하지 않고 닫아도 고친 것은 남는다. */
export function EditSession({ article, saved, draft }: EditSessionProps) {
  const { id } = article;
  const setEditDraft = useUIStore((s) => s.setEditDraft);
  const discardEditDraft = useUIStore((s) => s.discardEditDraft);
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const saving = state.kind === "saving";
  const empty = !draft.trim();
  // 고치기 시작한 본문. 저장하면 저장한 본문이 된다.
  const base = useRef(saved);
  const revision = useRef("");

  const write = (text: string) => {
    setEditDraft(id, text);
    if (text === base.current) forgetDraft(id);
    else keepDraft(id, { text, base: base.current, at: new Date().toISOString() });
    if (!saving) setState({ kind: "idle" });
  };

  const close = useCallback(() => {
    if (!saving) discardEditDraft(id);
  }, [saving, id, discardEditDraft]);

  const save = useCallback(async () => {
    if (saving || empty) return;
    setState({ kind: "saving" });
    try {
      revision.current = await saveContent(id, draft, revision.current);
    } catch (err) {
      setState({ kind: "failed", reason: reasonOf(err) });
      return;
    }
    base.current = draft;
    setState({ kind: "saved" });
    // 저장하는 사이에 더 쓴 것은 아직 저장하지 않은 것이다.
    const latest = useUIStore.getState().editDrafts[id];
    if (latest === undefined || latest === draft) forgetDraft(id);
    else keepDraft(id, { text: latest, base: draft, at: new Date().toISOString() });
  }, [saving, empty, id, draft]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || isDialogOpen()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
      if (e.key === "s" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [close, save]);

  return (
    <section className="edit-session" aria-label="본문 편집">
      <div className="edit-bar">
        <h1 className="edit-title">{articleTitle(article)}</h1>
        <SaveStatus state={state} dirty={draft !== saved} />
        <Button onClick={close} disabled={saving}>
          닫기
        </Button>
        <Button
          tone="primary"
          onClick={() => void save()}
          busy={saving}
          disabled={empty}
          tip={empty ? "본문이 비어 있습니다" : `${MOD_KEY} S`}
        >
          저장
        </Button>
      </div>
      <MarkdownEditor value={draft} onChange={write} articleId={id} />
    </section>
  );
}
