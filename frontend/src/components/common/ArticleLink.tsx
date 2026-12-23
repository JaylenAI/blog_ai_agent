import type { MouseEvent, ReactNode } from "react";
import { formatPlace } from "../../services/place";

interface ArticleLinkProps {
  articleId: number;
  className?: string;
  onOpen: () => void;
  children: ReactNode;
}

/** 글을 여는 링크. Ctrl 누르기나 가운데 단추로는 새 탭에서 열린다. */
export function ArticleLink({ articleId, className, onOpen, children }: ArticleLinkProps) {
  const handleClick = (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    onOpen();
  };
  return (
    <a
      href={formatPlace({ view: "write", articleId, panel: null })}
      className={className}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}
