export interface ProfileSettings {
  author: string;
  blog_name: string;
  blog_url: string;
  avatar_initials: string;
}

export interface ObsidianSettings {
  vault_path: string;
  frontmatter_tags: string[];
  auto_save: boolean;
}

export const LOG_LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface GeneralSettings {
  stage_timeout: number;
  image_generation_enabled: boolean;
  max_images_per_article: number;
  /** 검증 기준에 못 미칠 때 스스로 고쳐 쓰는 횟수. 0 이면 고쳐 쓰지 않는다. */
  max_rewrites: number;
  log_level: LogLevel;
}

export interface BrandPersona {
  name: string;
  tone: string;
  writing_style: string;
  target_audience: string;
  vocabulary_level: string;
  emoji_usage: boolean;
  first_person: string;
}

export interface BatchUpdateRequest {
  article_ids: number[];
  category?: string;
  tags?: string[];
  status?: string;
}

export interface BatchUpdateResult {
  updated: number;
  /** 그 사이에 지워져 고치지 못한 글. */
  not_found: number[];
  /** 만들고 있어 상태를 바꿀 수 없는 글. */
  being_written: number[];
}
