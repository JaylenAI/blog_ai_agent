import { create } from "zustand";
import type { Article } from "../types/article";
import type { GateKey } from "../constants/pipeline-stages";

export interface GateModalState {
  gate: GateKey;
  runId: number;
  articleId: number;
}

interface ArticleState {
  activeArticle: Article | null;
  articles: Article[];
  articleContent: string | null;
  gateModal: GateModalState | null;
  articlesLoading: boolean;

  setActiveArticle: (article: Article | null) => void;
  setArticles: (articles: Article[]) => void;
  addArticle: (article: Article) => void;
  /** 서버에서 다시 읽은 글 정보를 목록과 열린 글에 반영한다. 본문은 건드리지 않는다. */
  updateArticle: (article: Article) => void;
  setArticleContent: (content: string | null) => void;
  openGateModal: (modal: GateModalState) => void;
  closeGateModal: () => void;
  setArticlesLoading: (loading: boolean) => void;
}

export const useArticleStore = create<ArticleState>((set) => ({
  activeArticle: null,
  articles: [],
  articleContent: null,
  gateModal: null,
  articlesLoading: false,

  setActiveArticle: (article) =>
    set({ activeArticle: article, articleContent: null }),
  setArticles: (articles) =>
    set((s) => ({
      articles,
      activeArticle: articles.find((a) => a.id === s.activeArticle?.id) ?? s.activeArticle,
    })),
  addArticle: (article) =>
    set((s) => ({ articles: [article, ...s.articles] })),
  updateArticle: (article) =>
    set((s) => ({
      articles: s.articles.map((a) => (a.id === article.id ? article : a)),
      activeArticle: s.activeArticle?.id === article.id ? article : s.activeArticle,
    })),
  setArticleContent: (content) => set({ articleContent: content }),
  openGateModal: (modal) => set({ gateModal: modal }),
  closeGateModal: () => set({ gateModal: null }),
  setArticlesLoading: (loading) => set({ articlesLoading: loading }),
}));
