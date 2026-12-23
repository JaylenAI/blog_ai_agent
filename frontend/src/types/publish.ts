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
  width: number;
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
  status: string;
}

export interface ObsidianSettings {
  vault_path: string;
  frontmatter_tags: string[];
  auto_save: boolean;
}

export interface GeneralSettings {
  tistory_blog_url: string;
  stage_timeout: number;
  image_generation_enabled: boolean;
  max_images_per_article: number;
  log_level: string;
}

export interface BatchUpdateRequest {
  article_ids: number[];
  category?: string;
  tags?: string[];
  status?: string;
}
