import { useEffect, useRef } from "react";
import { useArticleStore } from "../stores/article-store";
import { useDialogStore } from "../stores/dialog-store";

/**
 * 화면이 바뀌며 초점이 있던 것이 사라지면 돌려주는 칸으로 옮긴다.
 * 그러지 않으면 자판으로 쓰는 사람은 맨 처음부터 다시 돌아야 한다.
 */
export function useKeepFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const last = useRef<Element | null>(null);
  const view = useArticleStore((s) => s.view);
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const topDialog = useDialogStore((s) => s.stack[s.stack.length - 1]);

  useEffect(() => {
    const remember = (e: FocusEvent) => {
      last.current = e.target as Element;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);

  useEffect(() => {
    const lost = last.current !== null && !last.current.isConnected;
    if (lost && !topDialog && document.activeElement === document.body) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [view, articleId, topDialog]);

  return ref;
}
