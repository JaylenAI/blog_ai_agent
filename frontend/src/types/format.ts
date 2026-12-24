import type { ArticleLength } from "./article";

/** 고른 길이에 맞는 분량. 프롬프트와 검증이 같은 값을 쓴다. */
export interface LengthPlan {
  chars: [number, number];
  sections: { min: number; max: number };
}

export interface BlogFormat {
  id: string;
  name: string;
  name_en: string;
  description: string;
  icon: string;
  /** 새 글 화면에서 눌러 쓸 수 있는 주제. 없으면 비어 있다. */
  example_topic: string;
  plans: Record<ArticleLength, LengthPlan>;
}

export interface FormatSuggestion {
  format_id: string;
  name: string;
  icon: string;
  confidence: number;
  reason: string;
}
