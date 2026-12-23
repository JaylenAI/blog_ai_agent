import { useState } from "react";
import { ARTICLE_STATUS, ARTICLE_STATUSES, EDITABLE_STATUSES } from "../../constants/article-status";
import { ARTICLE_LIST } from "../../constants/ui";
import { useArticleList, useArticleStats } from "../../hooks/use-article-list";
import { useSearchText } from "../../hooks/use-search-text";
import { changeStatus } from "../../services/article-actions";
import { formatDate } from "../../services/format-time";
import { articleTitle, useArticleStore } from "../../stores/article-store";
import { useUIStore } from "../../stores/ui-store";
import type { ArticleListItem, ArticleSort, ArticleStatus } from "../../types/article";
import { ArticleListNotice } from "../common/ArticleListNotice";
import { Highlight } from "../common/Highlight";
import { Pager } from "../common/Pager";

const SORTS: readonly { value: ArticleSort; label: string }[] = [
  { value: "relevance", label: "관련순" },
  { value: "newest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
  { value: "name", label: "이름순" },
];

export function DashboardPanel() {
  const search = useSearchText();
  const [status, setStatus] = useState<ArticleStatus | "all">("all");
  const [sort, setSort] = useState<ArticleSort>("relevance");
  // 조건을 바꾸면 첫 쪽부터 본다. 쪽 번호를 조건과 묶어 두면 따로 되돌릴 일이 없다.
  const condition = `${search.term}\n${status}\n${sort}`;
  const [position, setPosition] = useState({ condition, page: 1 });
  const page = position.condition === condition ? position.page : 1;

  const list = useArticleList({
    q: search.term,
    status: status === "all" ? [] : [status],
    sort,
    page,
    limit: ARTICLE_LIST.DASHBOARD_LIMIT,
  });

  return (
    <div className="dashboard">
      <DashboardStats />

      <div className="dash-controls">
        <input
          {...search.inputProps}
          className="dash-search"
          placeholder="제목과 본문 검색"
          aria-label="글 검색"
        />
        <select
          className="dash-select"
          aria-label="상태"
          value={status}
          onChange={(e) => setStatus(e.target.value as ArticleStatus | "all")}
        >
          <option value="all">전체 상태</option>
          {ARTICLE_STATUSES.map((s) => (
            <option key={s} value={s}>{ARTICLE_STATUS[s].label}</option>
          ))}
        </select>
        <select
          className="dash-select"
          aria-label="정렬"
          value={sort}
          onChange={(e) => setSort(e.target.value as ArticleSort)}
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      <ArticleListNotice
        list={list}
        searching={search.term !== ""}
        empty={
          search.term !== "" || status !== "all"
            ? "조건에 맞는 글이 없습니다"
            : "아직 만든 글이 없습니다"
        }
      />
      {list.data && list.data.total > 0 && (
        <>
          <div className="dash-list" aria-busy={list.loading}>
            {list.data.items.map((article) => (
              <DashboardItem key={article.id} article={article} query={search.term} />
            ))}
          </div>
          <div className="dash-foot">
            <span>{list.data.total.toLocaleString()}편</span>
            <Pager
              page={page}
              total={list.data.total}
              limit={ARTICLE_LIST.DASHBOARD_LIMIT}
              onChange={(next) => setPosition({ condition, page: next })}
            />
          </div>
        </>
      )}
    </div>
  );
}

function DashboardStats() {
  const { data, failure, reload } = useArticleStats();
  if (failure !== null) {
    return (
      <p className="list-note" role="alert">
        통계를 불러오지 못했습니다: {failure}{" "}
        <button className="link-btn" onClick={reload}>다시 시도</button>
      </p>
    );
  }

  const stats = [
    { label: "전체", value: data?.total },
    { label: ARTICLE_STATUS.published.label, value: data?.by_status.published },
    { label: ARTICLE_STATUS.draft.label, value: data?.by_status.draft },
    { label: "총 글자수", value: data?.total_words },
  ];
  return (
    <div className="dash-stats">
      {stats.map(({ label, value }) => (
        <div key={label} className="dash-stat">
          <div className="dash-stat-value">{value?.toLocaleString() ?? "–"}</div>
          <div className="dash-stat-label">{label}</div>
        </div>
      ))}
    </div>
  );
}

function DashboardItem({ article, query }: { article: ArticleListItem; query: string }) {
  const setActiveArticle = useArticleStore((s) => s.setActiveArticle);
  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);
  const { label, tone } = ARTICLE_STATUS[article.status];
  const editable = EDITABLE_STATUSES.includes(article.status);

  const open = () => {
    setActiveArticle(article);
    setSidebarPanel(null);
  };

  return (
    <div className="dash-item">
      <button className="dash-item-main" onClick={open}>
        <span className="dash-item-title">
          <Highlight text={articleTitle(article)} query={query} />
        </span>
        {article.excerpt && (
          <span className="dash-item-excerpt">
            <Highlight text={article.excerpt} query={query} />
          </span>
        )}
        <span className="dash-item-meta">
          <span className={`dash-status ${tone}`}>{label}</span>
          <span>{article.word_count.toLocaleString()}자</span>
          <span>{formatDate(article.created_at)}</span>
        </span>
      </button>
      <select
        className="dash-status-select"
        aria-label={`「${articleTitle(article)}」 상태 변경`}
        value={article.status}
        onChange={(e) => void changeStatus(article, e.target.value as ArticleStatus)}
      >
        {/* 생성 과정이 정한 상태는 지금 값으로만 보여 준다. */}
        {!editable && <option value={article.status} disabled>{label}</option>}
        {EDITABLE_STATUSES.map((s) => (
          <option key={s} value={s}>{ARTICLE_STATUS[s].label}</option>
        ))}
      </select>
    </div>
  );
}
