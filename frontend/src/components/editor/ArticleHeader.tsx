import { runLabel } from "../../services/pipeline/run-text";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Icons } from "../common/Icons";

const PRIMARY_TAGS = 2;

export function ArticleHeader({ article }: { article: Article }) {
  const label = runLabel(useActiveRun());
  const content = useArticleStore((s) => s.articleContent);
  const setEditDraft = useUIStore((s) => s.setEditDraft);

  return (
    <>
      <div className="editor-meta">
        {label && <Badge tone="accent">{label.text}</Badge>}
        <Counts article={article} />
        {content && (
          <Button
            size="sm"
            icon={<Icons.Doc s={12} />}
            onClick={() => setEditDraft(article.id, content)}
          >
            편집
          </Button>
        )}
      </div>

      <h1 className="editor-title">
        {article.category && <span className="cat">{article.category}</span>}
        {articleTitle(article)}
      </h1>
      {article.title && article.title !== article.topic && (
        <div className="editor-subtitle">{article.topic}</div>
      )}

      {article.tags.length > 0 && (
        <div className="tag-row">
          {article.tags.map((tag, i) => (
            <span key={`${tag}-${i}`} className={`tag ${i < PRIMARY_TAGS ? "primary" : ""}`}>
              #{tag}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/** 지금 글에 있는 것의 수. 아직 없는 것은 적지 않는다. 기준에 맞는지는 검증 탭이 말한다. */
function Counts({ article }: { article: Article }) {
  const counts = [
    { count: article.word_count, text: "자" },
    { name: "섹션", count: article.section_count, text: "개" },
    { name: "그림", count: article.image_count, text: "장" },
    { name: "참고자료", count: article.reference_count, text: "개" },
  ].filter(({ count }) => count > 0);
  return (
    <ul className="editor-counts">
      {counts.map(({ name, count, text }) => (
        <li key={name ?? text}>
          {name} {count.toLocaleString()}
          {text}
        </li>
      ))}
    </ul>
  );
}
