import { ARTICLE_STATUS } from "../../../constants/article-status";
import { useRemoval } from "../../../hooks/use-removal";
import { articlePlace } from "../../../services/place";
import { articleTitle } from "../../../stores/article-store";
import type { ArticleListItem } from "../../../types/article";
import { IconButton } from "../../common/Button";
import { Highlight } from "../../common/Highlight";
import { Icons } from "../../common/Icons";
import { UndoRemoval } from "../../common/UndoRemoval";
import { SbRow } from "./SbRow";

const VISIBLE_TAGS = 3;

interface ArticleRowProps {
  article: ArticleListItem;
  query: string;
  active: boolean;
  onOpen: () => void;
}

export function ArticleRow({ article, query, active, onOpen }: ArticleRowProps) {
  const { removal, touched, blocked, remove } = useRemoval(article);
  if (removal) return <UndoRemoval removal={removal} autoFocus={touched} />;

  const title = articleTitle(article);
  // 예전에 만든 글에는 겹치는 태그가 있을 수 있다.
  const allTags = [...new Set(article.tags)];
  const tags = allTags.slice(0, VISIBLE_TAGS);
  const hidden = allTags.length - tags.length;

  return (
    <div className="article-row-wrap">
      <div className="article-row-main">
        <SbRow
          indent={2}
          icon={<Icons.Doc />}
          label={<Highlight text={title} query={query} />}
          dot={ARTICLE_STATUS[article.status].tone === "active"}
          active={active}
          place={articlePlace(article.id)}
          onClick={onOpen}
        />
        {article.excerpt ? (
          <p className="article-row-excerpt">
            <Highlight text={article.excerpt} query={query} />
          </p>
        ) : (
          tags.length > 0 && (
            <div className="article-row-tags">
              {tags.map((tag) => (
                <span key={tag} className="article-tag-chip">#{tag}</span>
              ))}
              {hidden > 0 && <span className="article-tag-chip more">+{hidden}</span>}
            </div>
          )
        )}
      </div>
      <IconButton
        size="xs"
        mood="danger"
        className="article-delete-btn"
        label={`「${title}」 삭제`}
        tip={blocked ?? "삭제"}
        disabled={blocked !== null}
        autoFocus={touched}
        onClick={remove}
      >
        <Icons.X s={10} w={2} />
      </IconButton>
    </div>
  );
}
