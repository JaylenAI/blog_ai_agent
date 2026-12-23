import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { ARTICLE_STATUSES } from "../../constants/article-status";
import { useArticleStore } from "../../stores/article-store";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import { makeArticle, makeListItem, pageOf, resetRunStores } from "../../test/run-fixtures";
import type { ArticleStats, ArticleStatus } from "../../types/article";
import { DashboardPanel } from "../panels/DashboardPanel";

vi.mock("../../api/client", () => ({
  api: { articles: { list: vi.fn(), stats: vi.fn(), update: vi.fn() } },
}));
const list = vi.mocked(api.articles.list);
const stats = vi.mocked(api.articles.stats);
const lastQuery = () => list.mock.calls[list.mock.calls.length - 1]?.[0];

function statsOf(counts: Partial<Record<ArticleStatus, number>>, words: number): ArticleStats {
  const zero = Object.fromEntries(ARTICLE_STATUSES.map((s) => [s, 0]));
  const by_status = { ...zero, ...counts } as Record<ArticleStatus, number>;
  const total = Object.values(by_status).reduce((sum, n) => sum + n, 0);
  return { total, total_words: words, by_status };
}

describe("DashboardPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useToastStore.setState({ toasts: [] });
    useUIStore.setState({ sidebarPanel: "dashboard" });
    list.mockResolvedValue(pageOf([makeListItem({ id: 1, title: "첫 글" })], { total: 41 }));
    stats.mockResolvedValue({ success: true, data: statsOf({ draft: 30, published: 11 }, 1234567) });
  });

  it("통계는 지금 쪽이 아니라 서버가 센 전체를 보여 준다", async () => {
    const { container } = render(<DashboardPanel />);
    await screen.findByText("1,234,567");
    const values = [...container.querySelectorAll(".dash-stat-value")].map((v) => v.textContent);
    expect(values).toEqual(["41", "11", "30", "1,234,567"]);
  });

  it("조건을 바꾸면 첫 쪽부터 다시 읽는다", async () => {
    render(<DashboardPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "2쪽" }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 2, status: [] }));

    fireEvent.change(screen.getByRole("combobox", { name: "상태" }), { target: { value: "failed" } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 1, status: ["failed"] }));
  });

  it("검색어는 서버에 맡기고, 본문에서 찾은 문장을 보여 준다", async () => {
    render(<DashboardPanel />);
    await screen.findByText("첫 글");
    list.mockResolvedValue(pageOf([makeListItem({ excerpt: "…여기 redis 가 있다…" })]));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "redis" } });
    expect(await screen.findByText("redis", { selector: "mark" })).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ q: "redis", page: 1 });
  });

  it("읽지 못한 것과 0건을 구분한다", async () => {
    list.mockRejectedValueOnce(new ApiError(500, "디스크 오류"));
    render(<DashboardPanel />);
    expect(await screen.findByText("글 목록을 불러오지 못했습니다: 디스크 오류")).toBeInTheDocument();

    list.mockResolvedValue(pageOf([]));
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("아직 만든 글이 없습니다")).toBeInTheDocument();
  });

  it("상태를 바꾸면 목록과 통계를 다시 읽는다", async () => {
    vi.mocked(api.articles.update).mockResolvedValue({
      success: true,
      data: makeArticle({ id: 1, status: "published" }),
    });
    render(<DashboardPanel />);
    fireEvent.change(await screen.findByRole("combobox", { name: "「첫 글」 상태 변경" }), {
      target: { value: "published" },
    });
    await waitFor(() => expect(stats).toHaveBeenCalledTimes(2));
    expect(api.articles.update).toHaveBeenCalledWith(1, { status: "published" });
    expect(useToastStore.getState().toasts[0]?.message).toBe("상태를 「발행 완료」(으)로 바꿨습니다");
  });

  it("글을 열면 창을 닫는다", async () => {
    render(<DashboardPanel />);
    fireEvent.click(await screen.findByText("첫 글"));
    expect(useArticleStore.getState().activeArticle?.id).toBe(1);
    expect(useUIStore.getState().sidebarPanel).toBeNull();
  });
});
