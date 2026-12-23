import { runLabel } from "../../services/pipeline/run-state";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import { useUIStore } from "../../stores/ui-store";
import type { Article } from "../../types/article";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Icons } from "../common/Icons";

const PRIMARY_TAGS = 2;

export function ArticleHeader({ article, sectionCount }: { article: Article; sectionCount: number }) {
  const label = runLabel(useActiveRun());
  const content = useArticleStore((s) => s.articleContent);
  const setEditDraft = useUIStore((s) => s.setEditDraft);

  return (
    <>
      <div className="editor-meta">
        {label && (
          <>
            <Badge tone="accent">{label.text}</Badge>
            <span>·</span>
          </>
        )}
        <span>
          {article.word_count > 0 ? `${article.word_count.toLocaleString()}자` : "분량 미정"}
        </span>
        <span>·</span>
        <span>이미지 {article.image_count}장</span>
        <span>·</span>
        <span>편당 비용 $0</span>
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

      {(article.word_count > 0 || article.image_count > 0) && (
        <div className="meta-grid">
          <div className="meta-cell">
            <div className="k">참고자료</div>
            <div className="v">
              {article.reference_count}
              <span className="unit"> / 8~15</span>
            </div>
          </div>
          <div className="meta-cell">
            <div className="k">대섹션</div>
            <div className="v">
              {sectionCount}
              <span className="unit"> / 7~9</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
