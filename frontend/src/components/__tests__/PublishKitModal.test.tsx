import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { clickBackdrop, pressEscape } from "../../test/dialog";
import { makeGuide } from "../../test/run-fixtures";
import { PublishKitModal } from "../publish/PublishKitModal";
import { shortenDataUris } from "../publish/tabs/HtmlTab";

const mockGet = vi.fn();
const mockGetHtml = vi.fn();
const mockDraw = vi.fn();
const mockGuide = vi.fn();

vi.mock("../../services/publish/drawings", () => ({
  drawMissing: (...args: unknown[]) => mockDraw(...args),
}));

vi.mock("../../api/client", () => ({
  api: {
    pipeline: { guide: () => mockGuide() },
    publishKit: { get: (...args: unknown[]) => mockGet(...args) },
    articles: { getHtml: (...args: unknown[]) => mockGetHtml(...args) },
  },
}));

vi.mock("../editor/LazyMarkdownRenderer", () => ({
  LazyMarkdownRenderer: ({ content }: { content: string }) => (
    <div data-testid="md-renderer">{content.slice(0, 50)}</div>
  ),
}));

const mockOnClose = vi.fn();

const mockKit = {
  title: "테스트 글",
  category: "AI/ML",
  tags: ["LLM", "GPT", "AI"],
  markdown: "# 테스트\n\n본문입니다.",
  images: [
    {
      name: "image1.png",
      url: "/api/v1/articles/1/images/image1.png",
      drawing_key: null,
      drawing_url: null,
    },
  ],
  diagrams: [
    {
      name: "다이어그램 1",
      content: "graph TD\n  A-->B",
      drawing_key: "k1",
      drawing_url: "/api/v1/articles/1/drawings/k1",
    },
  ],
  drawing_style: { theme: "dark", background: "#1a1a2e", width: 1200, padding: 32, max_scale: 1.6 },
  references: [
    {
      url: "https://example.com/ref1",
      title: "참고자료 1",
      summary: "첫 번째 참고자료 요약",
      relevance_score: 0.95,
      source_type: "official",
    },
    {
      url: "https://github.com/repo",
      title: "GitHub 자료",
      summary: "GitHub 참고자료",
      relevance_score: 0.85,
      source_type: "github",
    },
  ],
  thumbnail_url: "/api/v1/articles/1/images/thumbnail.png",
  word_count: 1500,
  status: "published",
  published_url: "",
  published_at: null,
};

describe("PublishKitModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({ success: true, data: mockKit });
    mockGetHtml.mockResolvedValue({ success: true, data: "<h1>테스트</h1>" });
    mockDraw.mockResolvedValue({ drawn: 0, failed: 0 });
    mockGuide.mockResolvedValue({ success: true, data: makeGuide() });
  });

  it("renders header with title and word count", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => {
      expect(screen.getByText(/테스트 글/)).toBeInTheDocument();
      expect(screen.getByText(/1,500자/)).toBeInTheDocument();
    });
  });

  it("renders all 5 tabs", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => {
      expect(screen.getByText("Markdown")).toBeInTheDocument();
      expect(screen.getByText("HTML")).toBeInTheDocument();
      expect(screen.getByText("메타 정보")).toBeInTheDocument();
      expect(screen.getByText("참고자료")).toBeInTheDocument();
      expect(screen.getByText("이미지")).toBeInTheDocument();
    });
  });

  it("shows references badge with count", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => {
      const badges = screen.getAllByText("2");
      expect(badges.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows markdown tab by default", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => {
      expect(screen.getByText("렌더링")).toBeInTheDocument();
      expect(screen.getByText("원본")).toBeInTheDocument();
    });
  });

  it("switches to meta tab and shows metadata", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("메타 정보"));
    fireEvent.click(screen.getByText("메타 정보"));
    expect(screen.getByText("AI/ML")).toBeInTheDocument();
    expect(screen.getByText("LLM, GPT, AI")).toBeInTheDocument();
  });

  it("switches to references tab and shows references", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("참고자료"));
    fireEvent.click(screen.getByText("참고자료"));
    await waitFor(() => {
      expect(screen.getByText("참고자료 1")).toBeInTheDocument();
      expect(screen.getByText("GitHub 자료")).toBeInTheDocument();
      expect(screen.getByText("95%")).toBeInTheDocument();
      expect(screen.getByText("85%")).toBeInTheDocument();
    });
  });

  it("groups references by source type", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("참고자료"));
    fireEvent.click(screen.getByText("참고자료"));
    await waitFor(() => {
      expect(screen.getByText("공식 문서")).toBeInTheDocument();
      expect(screen.getByText("GitHub")).toBeInTheDocument();
    });
  });

  it("switches to images tab and shows thumbnail", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("이미지"));
    fireEvent.click(screen.getByText("이미지"));
    await waitFor(() => {
      expect(screen.getByText("썸네일")).toBeInTheDocument();
      expect(screen.getByAltText("썸네일")).toBeInTheDocument();
    });
  });

  it("shows image cards in images tab", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("이미지"));
    fireEvent.click(screen.getByText("이미지"));
    await waitFor(() => {
      expect(screen.getByText("image1.png")).toBeInTheDocument();
    });
  });

  it("shows the drawn diagram in images tab", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("이미지"));
    fireEvent.click(screen.getByText("이미지"));
    await waitFor(() => {
      expect(screen.getByText("다이어그램 1")).toBeInTheDocument();
    });
  });

  it("calls onClose on Escape key", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    pressEscape(screen.getByRole("dialog"));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("calls onClose when clicking overlay", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    clickBackdrop(screen.getByRole("dialog"));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("does not call onClose when clicking modal body", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    fireEvent.click(screen.getByRole("tab", { name: "HTML" }));
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it("has proper ARIA attributes", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    expect(screen.getByRole("dialog", { name: "발행 준비" })).toBeInTheDocument();
  });

  it("shows loading state initially", () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    expect(screen.getByText("발행에 쓸 내용을 불러오는 중...")).toBeInTheDocument();
  });

  it("shows published status in meta tab", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("메타 정보"));
    fireEvent.click(screen.getByText("메타 정보"));
    expect(screen.getByText("발행 완료")).toBeInTheDocument();
  });

  it("shows tag chips in meta tab", async () => {
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    await waitFor(() => screen.getByText("메타 정보"));
    fireEvent.click(screen.getByText("메타 정보"));
    expect(screen.getByText("LLM")).toBeInTheDocument();
    expect(screen.getByText("GPT")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();
  });

  it("says on the button that the copy is done", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { userAgent: "", clipboard: { writeText } });
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    fireEvent.click(await screen.findByRole("button", { name: "복사" }));
    expect(await screen.findByRole("button", { name: "복사했습니다" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(mockKit.markdown);
    vi.unstubAllGlobals();
  });

  it("says why the kit could not be read", async () => {
    mockGet.mockRejectedValue(new Error("서버가 응답하지 않습니다"));
    render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("서버가 응답하지 않습니다");

    mockGet.mockResolvedValue({ success: true, data: mockKit });
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("렌더링")).toBeInTheDocument();
  });

  describe("HTML tab", () => {
    const openHtml = async () => {
      render(<PublishKitModal articleId={1} onClose={mockOnClose} />);
      await screen.findByText("렌더링");
      fireEvent.click(screen.getByText("HTML"));
    };

    it("shows the server HTML and asks again when the image mode changes", async () => {
      await openHtml();
      expect(await screen.findByText("<h1>테스트</h1>")).toBeInTheDocument();
      expect(mockGetHtml).toHaveBeenLastCalledWith(1, "embed");

      mockGetHtml.mockResolvedValue({ success: true, data: "<p>자리</p>" });
      fireEvent.click(screen.getByText("그림 자리"));
      expect(await screen.findByText("<p>자리</p>")).toBeInTheDocument();
      expect(mockGetHtml).toHaveBeenLastCalledWith(1, "placeholder");
    });

    it("waits for the drawings, then reloads the kit once", async () => {
      let finish: (result: { drawn: number; failed: number }) => void = () => {};
      mockDraw.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      await openHtml();
      expect(screen.getByText("다이어그램을 그림으로 바꾸는 중...")).toBeInTheDocument();
      expect(mockGetHtml).not.toHaveBeenCalled();

      finish({ drawn: 1, failed: 1 });
      expect(await screen.findByText("<h1>테스트</h1>")).toBeInTheDocument();
      expect(screen.getByText(/다이어그램 1개는/)).toBeInTheDocument();
      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    it("says why the HTML could not be made", async () => {
      mockGetHtml.mockRejectedValue(new Error("아직 만들어진 본문이 없습니다"));
      await openHtml();
      expect(await screen.findByRole("alert")).toHaveTextContent("아직 만들어진 본문이 없습니다");
    });

    it("shortens image data on screen only", () => {
      const html = `<img src="data:image/png;base64,${"A".repeat(8192)}">`;
      expect(shortenDataUris(html)).toBe('<img src="data:image/png;base64,…(6KB)">');
    });
  });
});
