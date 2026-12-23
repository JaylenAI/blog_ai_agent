import { Suspense } from "react";
import { lazyPart } from "../../services/lazy-part";
import { LoadingSpinner } from "../common/LoadingSpinner";

const MarkdownRenderer = lazyPart(
  () => import("./MarkdownRenderer"),
  (m) => m.MarkdownRenderer,
);

interface Props {
  content: string;
  articleId?: number;
}

export function LazyMarkdownRenderer(props: Props) {
  return (
    <Suspense fallback={<LoadingSpinner message="본문을 준비하는 중..." />}>
      <MarkdownRenderer {...props} />
    </Suspense>
  );
}
