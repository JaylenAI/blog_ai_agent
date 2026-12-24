import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { REMOVAL_DELAY_MS } from "../../constants/ui";
import { useArticleStore } from "../../stores/article-store";
import { useListStore } from "../../stores/list-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useRemovalStore } from "../../stores/removal-store";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import { makeArticle, makeListItem, pageOf, resetRunStores } from "../../test/run-fixtures";
import type { ArticleListItem } from "../../types/article";
import { Sidebar } from "../layout/Sidebar";

vi.mock("../../api/client", () => ({
  api: { articles: { list: vi.fn(), get: vi.fn(), delete: vi.fn() } },
}));
const list = vi.mocked(api.articles.list);
const toasts = () => useToastStore.getState().toasts.map((t) => t.message);

/** 묶음마다 다른 요청을 보내므로 상태로 나눠 답한다. */
function serverHas(drafts: ArticleListItem[], published: ArticleListItem[] = [], total?: number) {
  list.mockImplementation(async (query) =>
    query?.status?.includes("published")
      ? pageOf(published)
      : pageOf(drafts, { total: total ?? drafts.length }),
  );
}

describe("Sidebar", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useToastStore.setState({ toasts: [] });
    useRemovalStore.setState({ removals: {} });
    useNotificationStore.setState({ notifications: [] });
    useUIStore.setState({ sidebarPanel: null, runPanelTab: "pipeline" });
    serverHas([]);
  });

  it("브랜드 마크와 앱 이름을 렌더링한다", () => {
    render(<Sidebar />);
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getByText("Blog Agent")).toBeInTheDocument();
    expect(screen.getByText(`v${__APP_VERSION__}`)).toBeInTheDocument();
  });

  it("최근 글과 전체 수를 보여 주고, 나머지는 글 보관함으로 안내한다", async () => {
    serverHas([makeListItem({ id: 1, title: "첫 글" }), makeListItem({ id: 2, title: "둘째 글" })], [], 1200);
    render(<Sidebar />);
    expect(await screen.findByText("둘째 글")).toBeInTheDocument();
    expect(screen.getByText("1,200")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "1,198편 더 보기" }));
    expect(useArticleStore.getState().view).toBe("library");
    expect(useListStore.getState().library.groups).toContain("draft");
    expect(useListStore.getState().library.groups).not.toContain("published");
  });

  it("발행 완료 묶음은 펼쳐야 보인다", async () => {
    serverHas([], [makeListItem({ id: 2, title: "발행된 글", status: "published" })]);
    render(<Sidebar />);
    await screen.findByText("아직 글이 없습니다");
    expect(screen.queryByText("발행된 글")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("발행 완료"));
    expect(await screen.findByText("발행된 글")).toBeInTheDocument();
  });

  it("검색은 서버에 맡기고 접힌 묶음의 결과도 펼친다", async () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByText("검색"));
    serverHas([], [makeListItem({ id: 2, title: "React 가이드", status: "published" })]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "react" } });
    expect(await screen.findByText("React", { selector: "mark" })).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ q: "react" }), expect.anything());
  });

  it("글을 키보드로도 연다", async () => {
    serverHas([makeListItem({ id: 10, title: "열 글" })]);
    render(<Sidebar />);
    const link = await screen.findByRole("link", { name: "열 글" });
    expect(link).toHaveAttribute("href", "?article=10");
    link.focus();
    await userEvent.keyboard("{Enter}");
    expect(useArticleStore.getState().activeArticle?.id).toBe(10);
  });

  it("겹치는 태그는 한 번만 보여 준다", async () => {
    serverHas([makeListItem({ tags: ["캐시", "캐시", "AI"] })]);
    render(<Sidebar />);
    expect(await screen.findByText("#캐시 #AI")).toBeInTheDocument();
    expect(screen.queryByText("+1")).not.toBeInTheDocument();
  });

  it("지우면 목록을 다시 읽고, 못 지우면 이유를 말한다", async () => {
    serverHas([makeListItem({ id: 3, title: "지울 글" })]);
    useArticleStore.getState().setActiveArticle(makeArticle({ id: 3 }));
    vi.mocked(api.articles.delete)
      .mockRejectedValueOnce(new ApiError(409, "생성 중인 글입니다"))
      .mockResolvedValueOnce({ success: true, data: { deleted: true } });
    render(<Sidebar />);

    const remove = async () => {
      const button = await screen.findByRole("button", { name: "「지울 글」 삭제" });
      vi.useFakeTimers();
      fireEvent.click(button);
      act(() => screen.getByRole("button", { name: "되돌리기" }).blur());
      expect(useArticleStore.getState().activeArticle).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(REMOVAL_DELAY_MS));
      vi.useRealTimers();
    };
    await remove();
    expect(toasts()).toEqual(["「지울 글」 글을 지우지 못했습니다: 생성 중인 글입니다"]);
    expect(useArticleStore.getState().activeArticle?.id).toBe(3);

    serverHas([]);
    await remove();
    expect(await screen.findByText("아직 글이 없습니다")).toBeInTheDocument();
    expect(useArticleStore.getState().activeArticle).toBeNull();
  });

  it("되돌리면 지우지 않고 열어 둔 글을 다시 연다", async () => {
    serverHas([makeListItem({ id: 3, title: "지울 글" })]);
    useArticleStore.getState().setActiveArticle(makeArticle({ id: 3 }));
    render(<Sidebar />);
    fireEvent.click(await screen.findByRole("button", { name: "「지울 글」 삭제" }));
    expect(screen.queryByRole("link", { name: "지울 글" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(screen.getByRole("link", { name: "지울 글" })).toBeInTheDocument();
    expect(useArticleStore.getState().activeArticle?.id).toBe(3);
    expect(api.articles.delete).not.toHaveBeenCalled();
  });

  it("만들고 있는 글은 지울 수 없다", async () => {
    serverHas([makeListItem({ id: 3, title: "쓰는 글", status: "generating" })]);
    render(<Sidebar />);
    expect(await screen.findByRole("button", { name: "「쓰는 글」 삭제" })).toBeDisabled();
  });

  it("unread 알림이 있을 때 배지를 표시한다", () => {
    useNotificationStore.setState({
      notifications: [
        {
          id: 1,
          type: "info",
          title: "테스트 알림",
          message: "테스트",
          timestamp: Date.now(),
          read: false,
        },
        {
          id: 2,
          type: "complete",
          title: "완료",
          message: "완료됨",
          timestamp: Date.now(),
          read: false,
        },
      ],
    });

    render(<Sidebar />);

    const alarmRow = screen.getByText("알림").closest(".sb-row");
    const badge = alarmRow?.querySelector(".count");
    expect(badge?.textContent).toBe("2");
  });

  it("'새 글 만들기' 는 열린 글을 닫는다", () => {
    useArticleStore.getState().setActiveArticle(makeArticle());
    render(<Sidebar />);
    fireEvent.click(screen.getByText("새 글 만들기"));
    expect(useArticleStore.getState().activeArticle).toBeNull();
  });
});
