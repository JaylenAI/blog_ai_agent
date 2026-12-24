import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { ARTICLE_STATUSES } from "../../constants/article-status";
import { useArticleStore } from "../../stores/article-store";
import { EMPTY_LIBRARY_FILTER, useListStore } from "../../stores/list-store";
import { useToastStore } from "../../stores/toast-store";
import { makeArticle, makeListItem, pageOf, resetRunStores } from "../../test/run-fixtures";
import type { ArticleStats, ArticleStatus } from "../../types/article";
import { LibraryView } from "../lists/LibraryView";

vi.mock("../../api/client", () => ({
  api: {
    articles: { list: vi.fn(), stats: vi.fn(), get: vi.fn(), update: vi.fn() },
    settings: { batchUpdate: vi.fn() },
  },
}));
const list = vi.mocked(api.articles.list);
const stats = vi.mocked(api.articles.stats);
const batchUpdate = vi.mocked(api.settings.batchUpdate);
const lastQuery = () => list.mock.calls[list.mock.calls.length - 1]?.[0];
const toasts = () => useToastStore.getState().toasts.map((t) => t.message);

function statsOf(counts: Partial<Record<ArticleStatus, number>>, words: number): ArticleStats {
  const zero = Object.fromEntries(ARTICLE_STATUSES.map((s) => [s, 0]));
  const by_status = { ...zero, ...counts } as Record<ArticleStatus, number>;
  const total = Object.values(by_status).reduce((sum, n) => sum + n, 0);
  return { total, total_words: words, by_status };
}

describe("LibraryView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useToastStore.setState({ toasts: [] });
    // jsdom 은 크기를 재지 못한다. 쪽 크기를 정해 두면 재지 않고 읽는다.
    useListStore.setState({ library: EMPTY_LIBRARY_FILTER, pageSize: 50 });
    useArticleStore.setState({ view: "library" });
    list.mockResolvedValue(pageOf([makeListItem({ id: 1, title: "첫 글" })], { total: 120, limit: 50 }));
    stats.mockResolvedValue({ success: true, data: statsOf({ draft: 90, published: 30 }, 1234567) });
  });

  it("수는 지금 쪽이 아니라 서버가 센 전체를 보여 준다", async () => {
    render(<LibraryView />);
    expect(await screen.findByText("모두 1,234,567자")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /전체/ })).toHaveTextContent("120");
    expect(screen.getByRole("button", { name: /초안/ })).toHaveTextContent("90");
  });

  it("조건을 바꾸면 첫 쪽부터 다시 읽는다", async () => {
    render(<LibraryView />);
    fireEvent.click(await screen.findByRole("button", { name: "2쪽" }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 2, status: [] }));
    fireEvent.click(screen.getByRole("button", { name: /실패/ }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 1, status: ["failed"] }));
  });

  it("검색은 서버에 맡기고, 본문에서 찾은 문장을 보여 준다", async () => {
    render(<LibraryView />);
    await screen.findByText("첫 글");
    list.mockResolvedValue(pageOf([makeListItem({ excerpt: "…여기 redis 가 있다…" })]));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "redis" } });
    expect(await screen.findByText("redis", { selector: "mark" })).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ q: "redis", page: 1, sort: "relevance" });
    expect(stats).toHaveBeenLastCalledWith("redis", expect.anything());
  });

  it("읽지 못한 것과 0건을 구분한다", async () => {
    list.mockRejectedValueOnce(new ApiError(500, "디스크 오류"));
    render(<LibraryView />);
    expect(await screen.findByText("글 목록을 불러오지 못했습니다: 디스크 오류")).toBeInTheDocument();

    list.mockResolvedValue(pageOf([]));
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("아직 만든 글이 없습니다")).toBeInTheDocument();
  });

  it("조건에 맞는 글이 없으면 조건을 지울 수 있다", async () => {
    useListStore.getState().filterLibrary({ q: "없는 말" });
    list.mockResolvedValue(pageOf([]));
    render(<LibraryView />);
    fireEvent.click(await screen.findByRole("button", { name: "조건 지우기" }));
    expect(useListStore.getState().library).toEqual(EMPTY_LIBRARY_FILTER);
  });

  it("상태를 바꾸면 목록과 통계를 다시 읽는다", async () => {
    vi.mocked(api.articles.update).mockResolvedValue({
      success: true,
      data: makeArticle({ id: 1, status: "published" }),
    });
    render(<LibraryView />);
    fireEvent.change(await screen.findByRole("combobox", { name: "「첫 글」 상태 변경" }), {
      target: { value: "published" },
    });
    await waitFor(() => expect(stats).toHaveBeenCalledTimes(2));
    expect(api.articles.update).toHaveBeenCalledWith(1, { status: "published" });
  });

  it("쪽을 넘겨도 고른 글이 남고, 고친 결과를 알린다", async () => {
    render(<LibraryView />);
    fireEvent.click(await screen.findByLabelText("「첫 글」 고르기"));
    list.mockResolvedValue(pageOf([makeListItem({ id: 2, title: "둘째 글" })], { total: 120, limit: 50, page: 2 }));
    fireEvent.click(screen.getByRole("button", { name: "2쪽" }));
    fireEvent.click(await screen.findByLabelText("「둘째 글」 고르기"));
    fireEvent.click(screen.getByRole("button", { name: "2편 고치기" }));

    const dialog = within(screen.getByRole("dialog"));
    const apply = dialog.getByRole("button", { name: "고치기" });
    expect(apply).toBeDisabled();
    fireEvent.change(dialog.getByLabelText("카테고리"), { target: { value: "AI" } });
    batchUpdate.mockResolvedValue({ success: true, data: { updated: 1, not_found: [2], being_written: [] } });
    fireEvent.click(apply);

    await waitFor(() =>
      expect(toasts()).toEqual(["글 1편을 고쳤습니다. 1편은 이미 지워져 고치지 못했습니다"]),
    );
    expect(batchUpdate).toHaveBeenCalledWith({ article_ids: [1, 2], category: "AI" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /편 고치기/ })).not.toBeInTheDocument();
  });

  it("고치지 못하면 까닭을 말하고 창을 열어 둔다", async () => {
    render(<LibraryView />);
    fireEvent.click(await screen.findByLabelText("「첫 글」 고르기"));
    fireEvent.click(screen.getByRole("button", { name: "1편 고치기" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("카테고리"), { target: { value: "AI" } });
    batchUpdate.mockRejectedValue(new ApiError(422, "카테고리: 50자 이하여야 합니다"));
    fireEvent.click(dialog.getByRole("button", { name: "고치기" }));
    await waitFor(() => expect(toasts()).toEqual(["고치지 못했습니다: 카테고리: 50자 이하여야 합니다"]));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("글을 누르면 연다", async () => {
    render(<LibraryView />);
    fireEvent.click(await screen.findByRole("link", { name: "첫 글" }));
    expect(useArticleStore.getState()).toMatchObject({ view: "write", activeArticle: { id: 1 } });
  });
});
