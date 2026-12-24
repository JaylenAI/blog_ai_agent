import { describe, it, expect, beforeEach } from "vitest";
import { useArticleStore } from "../article-store";
import { act } from "@testing-library/react";
import type { Article } from "../../types/article";

const mockArticle: Article = {
  id: 1,
  slug: "test-article",
  title: "테스트 글",
  topic: "MCP 서버",
  category: "AI",
  format_id: "concept",
  status: "draft",
  content_path: null,
  word_count: 0,
  image_count: 0,
  tags: [],
  reference_count: 0,
  section_count: 0,
  thumbnail_path: "",
  published_at: null,
  published_url: "",
  scheduled_at: null,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

beforeEach(() => {
  act(() =>
    useArticleStore.setState({
      activeArticle: null,
      articleContent: null,
      gateModal: null,
      revision: 0,
      names: {},
    }),
  );
});

describe("useArticleStore", () => {
  it("initializes with default values", () => {
    const s = useArticleStore.getState();
    expect(s.activeArticle).toBeNull();
    expect(s.articleContent).toBeNull();
    expect(s.gateModal).toBeNull();
    expect(s.revision).toBe(0);
  });

  it("setActiveArticle sets article and clears content", () => {
    act(() => useArticleStore.getState().setArticleContent("old content"));
    act(() => useArticleStore.getState().setActiveArticle(mockArticle));
    const s = useArticleStore.getState();
    expect(s.activeArticle).toEqual(mockArticle);
    expect(s.articleContent).toBeNull();
  });

  it("열어 둔 글을 다시 고르면 본문이 남는다", () => {
    act(() => {
      useArticleStore.getState().setActiveArticle(mockArticle);
      useArticleStore.getState().setArticleContent("# 본문");
      useArticleStore.getState().setActiveArticle({ ...mockArticle });
    });
    expect(useArticleStore.getState().articleContent).toBe("# 본문");
  });

  it("setActiveArticle to null clears article", () => {
    act(() => useArticleStore.getState().setActiveArticle(mockArticle));
    act(() => useArticleStore.getState().setActiveArticle(null));
    expect(useArticleStore.getState().activeArticle).toBeNull();
  });

  it("updateArticle 은 열린 글을 바꾸고 목록을 다시 읽게 하며 본문은 그대로 둔다", () => {
    act(() => {
      useArticleStore.getState().setActiveArticle(mockArticle);
      useArticleStore.getState().setArticleContent("# 본문");
      useArticleStore.getState().updateArticle({ ...mockArticle, title: "새 제목" });
    });
    const s = useArticleStore.getState();
    expect(s.activeArticle?.title).toBe("새 제목");
    expect(s.names[1]).toBe("새 제목");
    expect(s.revision).toBe(1);
    expect(s.articleContent).toBe("# 본문");
  });

  it("열지 않은 글이 바뀌어도 열린 글은 그대로다", () => {
    act(() => {
      useArticleStore.getState().setActiveArticle(mockArticle);
      useArticleStore.getState().updateArticle({ ...mockArticle, id: 2, title: null });
    });
    const s = useArticleStore.getState();
    expect(s.activeArticle?.id).toBe(1);
    expect(s.names).toEqual({ 1: "테스트 글", 2: "MCP 서버" });
  });

  it("setArticleContent updates content", () => {
    act(() => useArticleStore.getState().setArticleContent("# 새 내용"));
    expect(useArticleStore.getState().articleContent).toBe("# 새 내용");
  });

  it("openGateModal sets gate and runId", () => {
    act(() => useArticleStore.getState().openGateModal({ gate: "gate_one", runId: 42, articleId: 1 }));
    const modal = useArticleStore.getState().gateModal;
    expect(modal).toEqual({ gate: "gate_one", runId: 42, articleId: 1 });
  });

  it("closeGateModal clears modal", () => {
    act(() => useArticleStore.getState().openGateModal({ gate: "gate_two", runId: 10, articleId: 1 }));
    act(() => useArticleStore.getState().closeGateModal());
    expect(useArticleStore.getState().gateModal).toBeNull();
  });
});
