import { ARTICLE_STATUS, EDITABLE_STATUSES } from "../../constants/article-status";
import { changeStatus, showArticle } from "../../services/article-actions";
import { formatDate } from "../../services/format-time";
import { articlePlace } from "../../services/place";
import { articleTitle } from "../../stores/article-store";
import type { ArticleListItem, ArticleStatus } from "../../types/article";
import { IconButton } from "../common/Button";
import { Highlight } from "../common/Highlight";
import { Icons } from "../common/Icons";
import { PlaceLink } from "../common/PlaceLink";
import { StatusBadge } from "./StatusBadge";

interface ArticleTableProps {
  articles: readonly ArticleListItem[];
  query: string;
  selected: ReadonlySet<number>;
  onSelect: (articleIds: readonly number[], on: boolean) => void;
  onDelete: (article: ArticleListItem) => void;
}

export function ArticleTable({ articles, query, selected, onSelect, onDelete }: ArticleTableProps) {
  const ids = articles.map(({ id }) => id);
  const chosen = ids.filter((id) => selected.has(id)).length;

  return (
    <table className="list-table">
      <thead>
        <tr>
          <th className="col-check">
            <label className="list-check">
              <input
                ref={(box) => {
                  if (box) box.indeterminate = chosen > 0 && chosen < ids.length;
                }}
                type="checkbox"
                aria-label="이 쪽 모두 고르기"
                checked={chosen === ids.length}
                onChange={() => onSelect(ids, chosen < ids.length)}
              />
            </label>
          </th>
          <th>제목</th>
          <th className="col-status">상태</th>
          <th className="col-number">분량</th>
          <th className="col-date">만든 날</th>
          <th className="col-actions">
            <span className="sr-only">지우기</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {articles.map((article) => {
          const title = articleTitle(article);
          return (
            <tr key={article.id} data-selected={selected.has(article.id) || undefined}>
              <td className="col-check">
                <label className="list-check">
                  <input
                    type="checkbox"
                    aria-label={`「${title}」 고르기`}
                    checked={selected.has(article.id)}
                    onChange={(e) => onSelect([article.id], e.target.checked)}
                  />
                </label>
              </td>
              <td className="col-main">
                <PlaceLink
                  place={articlePlace(article.id)}
                  className="list-link"
                  onOpen={() => showArticle(article)}
                >
                  <Highlight text={title} query={query} />
                </PlaceLink>
                {article.excerpt && (
                  <p className="list-excerpt">
                    <Highlight text={article.excerpt} query={query} />
                  </p>
                )}
              </td>
              <td className="col-status">
                <StatusPicker article={article} />
              </td>
              <td className="col-number">{article.word_count.toLocaleString()}자</td>
              <td className="col-date">{formatDate(article.created_at)}</td>
              <td className="col-actions">
                <IconButton
                  label={`「${title}」 지우기`}
                  title="지우기"
                  onClick={() => onDelete(article)}
                >
                  <Icons.Trash s={14} />
                </IconButton>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** 상태 표시. 사람이 정할 수 있는 상태면 그 자리에서 바꾼다. */
function StatusPicker({ article }: { article: ArticleListItem }) {
  const display = ARTICLE_STATUS[article.status];
  if (!EDITABLE_STATUSES.includes(article.status)) return <StatusBadge {...display} />;
  return (
    <span className="status-pick">
      <StatusBadge {...display} />
      <Icons.Chevron s={11} />
      <select
        aria-label={`「${articleTitle(article)}」 상태 변경`}
        value={article.status}
        onChange={(e) => void changeStatus(article, e.target.value as ArticleStatus)}
      >
        {EDITABLE_STATUSES.map((status) => (
          <option key={status} value={status}>
            {ARTICLE_STATUS[status].label}
          </option>
        ))}
      </select>
    </span>
  );
}
