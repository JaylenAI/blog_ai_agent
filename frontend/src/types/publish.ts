import type { Article, ArticleStatus } from "./article";

export interface PublishKitImage {
  name: string;
  url: string;
  /** SVG 만 값이 있다. drawing_url 이 비어 있으면 아직 PNG 로 그리지 않은 것이다. */
  drawing_key: string | null;
  drawing_url: string | null;
}

export interface PublishKitDiagram {
  name: string;
  content: string;
  drawing_key: string;
  drawing_url: string | null;
}

/** 발행용 PNG 를 그리는 방식. 서버 설정이 정한다. */
export interface DrawingStyle {
  theme: string;
  background: string;
  /** PNG 의 폭. 그림은 양옆 · 위아래로 padding 을 두고 그 안에 들어간다. */
  width: number;
  padding: number;
  /** 작은 그림을 이보다 크게 늘리지 않는다. */
  max_scale: number;
}

/** 발행용 HTML 에 그림을 넣는 방식. */
export type ImageMode = "embed" | "placeholder";

export interface ReferenceItem {
  url: string;
  title: string;
  summary: string;
  relevance_score: number;
  source_type: string;
}

export interface PublishKit {
  title: string;
  category: string;
  tags: string[];
  markdown: string | null;
  images: PublishKitImage[];
  diagrams: PublishKitDiagram[];
  drawing_style: DrawingStyle;
  references: ReferenceItem[];
  thumbnail_url: string | null;
  word_count: number;
  status: ArticleStatus;
  published_url: string;
  published_at: string | null;
}

export interface PublicationResult {
  article: Article;
  /** 저장해 둔 Obsidian 노트를 고치지 못한 이유. 발행 기록은 남았다. */
  obsidian_error: string;
}
