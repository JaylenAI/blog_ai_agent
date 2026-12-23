export interface Article {
  id: number;
  slug: string;
  title: string | null;
  topic: string;
  category: string | null;
  format_id: string;
  status: ArticleStatus;
  content_path: string | null;
  word_count: number;
  image_count: number;
  tags: string[];
  reference_count: number;
  section_count: number;
  thumbnail_path: string;
  published_at: string | null;
  /** 블로그에 올린 주소. 아직 올리지 않았으면 비어 있다. */
  published_url: string;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ArticleStatus =
  | "draft"
  | "researching"
  | "outlining"
  | "generating"
  | "validating"
  | "review"
  | "gate_one"
  | "ready"
  | "published"
  | "failed";

export interface ArticleListItem extends Article {
  /** 검색어가 제목이 아니라 본문에 있을 때, 그 앞뒤 문장. */
  excerpt: string | null;
}

/** relevance 는 제목에 검색어가 있는 글을 앞에 둔다. 검색어가 없으면 최신순과 같다. */
export type ArticleSort = "relevance" | "newest" | "oldest" | "longest" | "name";

export interface PageQuery {
  page?: number;
  limit?: number;
}

/** 목록 한 쪽. total 은 조건에 맞는 전체 수다. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ArticleQuery extends PageQuery {
  q?: string;
  /** 비우면 모든 상태. */
  status?: readonly ArticleStatus[];
  sort?: ArticleSort;
}

export interface ArticlePage extends Page<ArticleListItem> {
  /** 서버가 검색 색인을 채우는 중이면 결과가 덜 나올 수 있다. */
  indexing: boolean;
}

/** 고치거나 되돌리기 전에 남겨 둔 본문 하나. */
export interface ArticleVersion {
  version_id: string;
  timestamp: string;
  size: number;
  word_count: number;
}

export interface ArticleStats {
  total: number;
  total_words: number;
  by_status: Record<ArticleStatus, number>;
}

/** 생성 분량. 글자 수 범위는 글 형식 정의가 정한다. */
export type ArticleLength = "standard" | "long";

export interface ArticleCreate {
  topic: string;
  title?: string;
  format_id?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string | null;
}
