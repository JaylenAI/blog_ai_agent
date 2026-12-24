import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Editor } from "../editor/Editor";
import { keptDraft } from "../../services/drafts";
import { EMPTY_RUN } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { useUIStore } from "../../stores/ui-store";
import { makeEvent, openArticleWithEvents } from "../../test/run-fixtures";
import type { Article } from "../../types/article";

vi.mock("../../api/client", () => ({
  api: {
    articles: {
      get: vi.fn().mockResolvedValue({ success: true, data: null }),
      updateContent: vi.fn().mockResolvedValue({ success: true, data: { word_count: 1, revision: "r1" } }),
      getContent: vi.fn().mockResolvedValue(null),
    },
    formats: {
      list: vi.fn().mockResolvedValue({ success: true, data: [] }),
      suggest: vi.fn().mockResolvedValue({ success: true, data: [] }),
    },
  },
}));

vi.mock("../editor/LazyMarkdownRenderer", () => ({
  LazyMarkdownRenderer: ({ content }: { content: string }) => (
    <div data-testid="md-renderer">{content.slice(0, 100)}</div>
  ),
}));

import { api } from "../../api/client";

const baseArticle: Article = {
  id: 1,
  slug: "test-article",
  topic: "테스트 주제",
  title: "테스트 제목",
  status: "draft",
  category: "AI/LLM",
  format_id: "concept",
  content_path: "",
  word_count: 5000,
  image_count: 3,
  tags: ["AI", "RAG", "LLM"],
  reference_count: 10,
  section_count: 7,
  thumbnail_path: "",
  published_at: null,
  published_url: "",
  scheduled_at: null,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

describe("Editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useArticleStore.setState({
      articleContent: null,
      activeArticle: null,
    });
    usePipelineStore.getState().reset();
    useUIStore.setState({ editDrafts: {} });
    localStorage.clear();
  });

  it("renders article title", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("테스트 제목")).toBeInTheDocument();
  });

  it("renders topic as subtitle when different from title", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("테스트 주제")).toBeInTheDocument();
  });

  it("renders category badge", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("AI/LLM")).toBeInTheDocument();
  });

  it("renders tags", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("#AI")).toBeInTheDocument();
    expect(screen.getByText("#RAG")).toBeInTheDocument();
    expect(screen.getByText("#LLM")).toBeInTheDocument();
  });

  it("renders word count", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText(/5,000자/)).toBeInTheDocument();
  });

  it("renders image count", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("그림 3장")).toBeInTheDocument();
  });

  it("shows pipeline mode label when active", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "stage_start", stage: "researcher" })],
      baseArticle,
    );
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("자료 조사 중")).toBeInTheDocument();
  });

  it("renders markdown content when available", () => {
    useArticleStore.setState({ articleContent: "# 테스트 콘텐츠" });
    render(<Editor article={baseArticle} />);
    expect(screen.getByTestId("md-renderer")).toBeInTheDocument();
  });

  it("shows skeleton sections in early stage without content", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getAllByText("대기").length).toBeGreaterThan(0);
  });

  it("한 번도 쓰지 않은 글에서 바로 시작할 수 있다", async () => {
    usePipelineStore.getState().setRun(baseArticle.id, EMPTY_RUN);
    render(<Editor article={baseArticle} />);
    expect(await screen.findByRole("button", { name: /생성 시작/ })).toBeEnabled();
    expect(screen.queryByText("대기")).not.toBeInTheDocument();
  });

  it("shows edit button when content exists", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    expect(screen.getByRole("button", { name: "편집" })).toBeInTheDocument();
  });

  it("opens the editor with the current content on edit click", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    expect(screen.getByRole("textbox")).toHaveValue("# Content");
    expect(screen.getByRole("button", { name: "닫기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeInTheDocument();
  });

  it("closes without a trace when nothing changed", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/저장하지 않은 수정/)).not.toBeInTheDocument();
  });

  it("offers unsaved changes again after closing", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 수정" } });
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByTestId("md-renderer")).toHaveTextContent("# Content");
    fireEvent.click(screen.getByRole("button", { name: "이어서 쓰기" }));
    expect(screen.getByRole("textbox")).toHaveValue("# 수정");
  });

  it("brings back changes that were removed by mistake", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 수정" } });
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));

    fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    expect(keptDraft(1)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(keptDraft(1)?.text).toBe("# 수정");
  });

  it("saves in place and keeps the editor open", async () => {
    useArticleStore.setState({ activeArticle: baseArticle, articleContent: "# Old" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText("저장했습니다")).toBeInTheDocument();
    expect(api.articles.updateContent).toHaveBeenCalledWith(1, "# Updated", "");
    expect(screen.getByRole("textbox")).toHaveValue("# Updated");
    expect(keptDraft(1)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.getByTestId("md-renderer")).toHaveTextContent("# Updated");
  });

  it("tells the server that the next save continues the same edit", async () => {
    useArticleStore.setState({ activeArticle: baseArticle, articleContent: "# Old" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 하나" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText("저장했습니다");

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 둘" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(api.articles.updateContent).toHaveBeenLastCalledWith(1, "# 둘", "r1"),
    );
  });

  it("does not save an empty body", () => {
    useArticleStore.setState({ articleContent: "# Content" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  " } });
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("keeps the draft and shows the reason when saving is refused", async () => {
    vi.mocked(api.articles.updateContent).mockResolvedValueOnce({
      success: false,
      data: null,
      error: "디스크 공간 부족",
    } as never);
    useArticleStore.setState({ activeArticle: baseArticle, articleContent: "# Old" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/디스크 공간 부족/)).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("# Updated");
  });

  it("keeps the editor open when more was typed while saving", async () => {
    let finish: (response: never) => void = () => {};
    vi.mocked(api.articles.updateContent).mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    useArticleStore.setState({ activeArticle: baseArticle, articleContent: "# Old" });
    render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 하나" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# 하나 둘" } });
    finish({ success: true, data: { word_count: 1, revision: "r1" } } as never);

    await waitFor(() => expect(useArticleStore.getState().articleContent).toBe("# 하나"));
    expect(screen.getByRole("textbox")).toHaveValue("# 하나 둘");
    expect(keptDraft(1)).toMatchObject({ text: "# 하나 둘", base: "# 하나" });
  });

  it("does not leak a draft into another article", () => {
    useArticleStore.setState({ articleContent: "# A" });
    const { rerender } = render(<Editor article={baseArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# A 수정" } });

    rerender(<Editor article={{ ...baseArticle, id: 2 }} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    rerender(<Editor article={baseArticle} />);
    expect(screen.getByRole("textbox")).toHaveValue("# A 수정");
  });

  it("uses topic as title when title is null", () => {
    const noTitleArticle = { ...baseArticle, title: null };
    render(<Editor article={noTitleArticle} />);
    expect(screen.getByText("테스트 주제")).toBeInTheDocument();
  });

  it("leaves out counts of what the article does not have yet", () => {
    render(<Editor article={{ ...baseArticle, section_count: 0, image_count: 0 }} />);
    expect(screen.queryByText(/섹션|그림/)).not.toBeInTheDocument();
  });

  it("shows section and reference counts", () => {
    render(<Editor article={baseArticle} />);
    expect(screen.getByText("섹션 7개")).toBeInTheDocument();
    expect(screen.getByText("참고자료 10개")).toBeInTheDocument();
  });
});
