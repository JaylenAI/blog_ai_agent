import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { MAX_QUERY_CHARS } from "../constants/lists";
import { DEBOUNCE } from "../constants/ui";

/** 「도ㅋ」 처럼 아직 다 쓰지 않은 글자로 끝난다. */
const UNFINISHED = /[ㄱ-ㅎㅏ-ㅣ]$/;

/** 검색 칸의 글자. 입력이 멈춘 뒤에만 onTerm 으로 검색어를 알린다. */
export function useSearchText(term: string, onTerm: (term: string) => void) {
  const [text, setText] = useState(term);
  const [composing, setComposing] = useState(false);

  // 뒤로 가기나 「조건 지우기」 처럼 밖에서 검색어를 바꾸면 칸도 따라간다.
  const [known, setKnown] = useState(term);
  if (term !== known) {
    setKnown(term);
    if (term !== text.trim()) setText(term);
  }

  useEffect(() => {
    if (text.trim() === term || (composing && UNFINISHED.test(text))) return;
    const wait = composing ? DEBOUNCE.SEARCH_COMPOSING_MS : DEBOUNCE.SEARCH_MS;
    const timer = setTimeout(() => onTerm(text.trim()), wait);
    return () => clearTimeout(timer);
  }, [text, composing, term, onTerm]);

  const clear = useCallback(() => {
    setText("");
    onTerm("");
  }, [onTerm]);

  return {
    clear,
    inputProps: {
      type: "search",
      value: text,
      maxLength: MAX_QUERY_CHARS,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setText(e.target.value),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: () => setComposing(false),
    },
  } as const;
}
