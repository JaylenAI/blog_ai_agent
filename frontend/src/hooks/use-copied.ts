import { useEffect, useState } from "react";
import { COPIED_NOTE_MS } from "../constants/ui";
import { toastError } from "../services/article-actions";
import { copyText } from "../services/clipboard";

/** 글을 복사하고 잠시 동안 복사했다고 알린다. name 은 하지 못했을 때 부르는 이름이다. */
export function useCopied(text: string, name: string) {
  const [last, setLast] = useState<{ text: string } | null>(null);

  useEffect(() => {
    if (!last) return;
    const timer = setTimeout(() => setLast(null), COPIED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [last]);

  const copy = async () => {
    try {
      await copyText(text);
      setLast({ text });
    } catch (err) {
      toastError(`${name} 복사 실패`, err);
    }
  };
  // 그 사이 내용이 바뀌었으면 복사한 것이 아니다.
  return { copied: last?.text === text, copy };
}
