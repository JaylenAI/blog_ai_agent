import type { ValidationItem } from "../types/pipeline";

/** 검증 분류와 화면에 보이는 순서 */
export const VALIDATION_CATEGORIES: readonly {
  key: ValidationItem["category"];
  title: string;
  note: string;
}[] = [
  { key: "style", title: "글 양식", note: "스타일 가이드" },
  { key: "seo", title: "SEO", note: "검색엔진" },
  { key: "aeo", title: "AEO", note: "답변엔진" },
  { key: "geo", title: "GEO", note: "생성엔진" },
];
