import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../../api/client";
import { makeArticle } from "../../test/run-fixtures";
import type { PublishKit } from "../../types/publish";
import { PublicationBar } from "../publish/PublicationBar";

const URL = "https://me.tistory.com/entry/첫-글";
const kit = (overrides: Partial<PublishKit> = {}): PublishKit => ({
  title: "글",
  category: "",
  tags: [],
  markdown: "# 본문",
  images: [],
  diagrams: [],
  drawing_style: { theme: "dark", background: "#000", width: 1200, padding: 32, max_scale: 1.6 },
  references: [],
  thumbnail_url: null,
  word_count: 10,
  status: "ready",
  published_url: "",
  published_at: null,
  ...overrides,
});

describe("PublicationBar", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("주소를 적으면 발행 완료가 된 글을 알린다", async () => {
    const article = makeArticle({ status: "published", published_url: URL });
    const record = vi
      .spyOn(api.articles, "recordPublication")
      .mockResolvedValue({ success: true, data: { article, obsidian_error: "" } });
    const onChange = vi.fn();
    render(<PublicationBar articleId={1} kit={kit()} onChange={onChange} />);

    const save = screen.getByRole("button", { name: "발행 완료로 적기" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Tistory에 올린 글 주소"), {
      target: { value: ` ${URL} ` },
    });
    fireEvent.click(save);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(article));
    expect(record).toHaveBeenCalledWith(1, URL);
  });

  it("서버가 거절한 이유를 보여 주고 적은 주소를 남긴다", async () => {
    vi.spyOn(api.articles, "recordPublication").mockRejectedValue(new Error("글 주소가 아닙니다"));
    render(<PublicationBar articleId={1} kit={kit()} onChange={vi.fn()} />);
    const input = screen.getByLabelText("Tistory에 올린 글 주소");
    fireEvent.change(input, { target: { value: "https://me.tistory.com/" } });
    fireEvent.click(screen.getByRole("button", { name: "발행 완료로 적기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("글 주소가 아닙니다");
    expect(input).toHaveValue("https://me.tistory.com/");
  });

  it("기록을 지워도 적었던 주소를 남긴다", async () => {
    const cleared = makeArticle({ status: "ready", published_url: "" });
    vi.spyOn(api.articles, "clearPublication").mockResolvedValue({
      success: true,
      data: { article: cleared, obsidian_error: "" },
    });
    const published = kit({ status: "published", published_url: URL });
    const { rerender } = render(
      <PublicationBar articleId={1} kit={published} onChange={() => rerenderCleared()} />,
    );
    const rerenderCleared = () =>
      rerender(<PublicationBar articleId={1} kit={kit()} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "기록 지우기" }));
    expect(await screen.findByLabelText("Tistory에 올린 글 주소")).toHaveValue(URL);
  });

  it("이미 적은 글은 주소를 링크로 보여 준다", () => {
    render(
      <PublicationBar
        articleId={1}
        kit={kit({ status: "published", published_url: URL, published_at: "2026-01-02T00:00:00Z" })}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: URL })).toHaveAttribute("href", URL);
    fireEvent.click(screen.getByRole("button", { name: "주소 고치기" }));
    expect(screen.getByLabelText("Tistory에 올린 글 주소")).toHaveValue(URL);
  });
});
