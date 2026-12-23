import { create } from "zustand";
import type { Article } from "../types/article";
import type { GateKey } from "../constants/pipeline-stages";
import type { ListView, MainView } from "../constants/views";

export interface GateModalState {
  gate: GateKey;
  runId: number;
  articleId: number;
}

/** 번호만 알고 여는 중인 글. 열지 못했으면 이유가 남는다. */
export interface OpeningArticle {
  id: number;
  failure: string | null;
}

interface ArticleState {
  view: MainView;
  activeArticle: Article | null;
  opening: OpeningArticle | null;
  articleContent: string | null;
  gateModal: GateModalState | null;
  /** 글이 생기거나 바뀌거나 지워질 때마다 오른다. 목록과 통계가 이 값을 보고 다시 읽는다. */
  revision: number;
  /** 열어 두지 않은 글의 소식을 알릴 때 쓰는 이름. 지금까지 서버에서 받은 글만 있다. */
  names: Readonly<Record<number, string>>;

  /** 글을 연다. null 이면 새 글을 시작하는 화면이다. */
  setActiveArticle: (article: Article | null) => void;
  /** 열어 둔 글을 닫고 그 자리에 목록을 연다. */
  showList: (view: ListView) => void;
  setOpening: (opening: OpeningArticle | null) => void;
  /** 서버에서 다시 읽은 글을 화면에 반영한다. 본문은 건드리지 않는다. */
  updateArticle: (article: Article) => void;
  markArticlesChanged: () => void;
  rememberNames: (articles: readonly Article[]) => void;
  setArticleContent: (content: string | null) => void;
  openGateModal: (modal: GateModalState) => void;
  closeGateModal: () => void;
}

export function articleTitle(article: Article): string {
  return article.title || article.topic;
}

function namesOf(articles: readonly Article[]): Record<number, string> {
  return Object.fromEntries(articles.map((a) => [a.id, articleTitle(a)]));
}

export const useArticleStore = create<ArticleState>((set) => ({
  view: "write",
  activeArticle: null,
  opening: null,
  articleContent: null,
  gateModal: null,
  revision: 0,
  names: {},

  setActiveArticle: (article) =>
    set((s) => ({
      view: "write",
      activeArticle: article,
      opening: null,
      // 이미 열어 둔 글을 다시 고르면 본문을 새로 읽지 않으므로 지우지 않는다.
      articleContent: article && s.activeArticle?.id === article.id ? s.articleContent : null,
      names: article ? { ...s.names, ...namesOf([article]) } : s.names,
    })),
  showList: (view) =>
    set({ view, activeArticle: null, opening: null, articleContent: null, gateModal: null }),
  setOpening: (opening) => set({ opening }),
  updateArticle: (article) =>
    set((s) => ({
      activeArticle: s.activeArticle?.id === article.id ? article : s.activeArticle,
      names: { ...s.names, ...namesOf([article]) },
      revision: s.revision + 1,
    })),
  markArticlesChanged: () => set((s) => ({ revision: s.revision + 1 })),
  rememberNames: (articles) => set((s) => ({ names: { ...s.names, ...namesOf(articles) } })),
  setArticleContent: (content) => set({ articleContent: content }),
  openGateModal: (modal) => set({ gateModal: modal }),
  closeGateModal: () => set({ gateModal: null }),
}));
