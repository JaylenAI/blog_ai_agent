import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { DEBOUNCE } from "../constants/ui";

/** 「도ㅋ」 처럼 아직 다 쓰지 않은 글자로 끝난다. */
const UNFINISHED = /[ㄱ-ㅎㅏ-ㅣ]$/;

/** 검색 칸의 글자와, 입력이 멈춘 뒤에만 바뀌는 검색어. */
export function useSearchText() {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    if (composing && UNFINISHED.test(text)) return;
    const wait = composing ? DEBOUNCE.SEARCH_COMPOSING_MS : DEBOUNCE.SEARCH_MS;
    const timer = setTimeout(() => setTerm(text.trim()), wait);
    return () => clearTimeout(timer);
  }, [text, composing]);

  const clear = useCallback(() => {
    setText("");
    setTerm("");
  }, []);

  return {
    term,
    clear,
    inputProps: {
      type: "search",
      value: text,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setText(e.target.value),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: () => setComposing(false),
    },
  } as const;
}
