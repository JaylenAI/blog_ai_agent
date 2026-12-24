import { useMemo } from "react";

const SPECIAL = /[.*+?^${}()|[\]\\]/g;

/** 글에서 검색어가 나오는 자리를 표시한다. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const pattern = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    return new RegExp(`(${words.map((w) => w.replace(SPECIAL, "\\$&")).join("|")})`, "gi");
  }, [query]);

  if (!pattern) return <>{text}</>;
  // 묶음이 하나인 식으로 자르면 홀수 번째가 검색어다.
  return (
    <>
      {text.split(pattern).map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part))}
    </>
  );
}
