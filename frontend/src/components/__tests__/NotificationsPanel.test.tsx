import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { useArticleStore } from "../../stores/article-store";
import { useNotificationStore } from "../../stores/notification-store";
import { useUIStore } from "../../stores/ui-store";
import { makeArticle, resetRunStores } from "../../test/run-fixtures";
import { NotificationsPanel } from "../panels/NotificationsPanel";

vi.mock("../../api/client", () => ({ api: { articles: { get: vi.fn() } } }));

describe("NotificationsPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useNotificationStore.setState({ notifications: [] });
    useUIStore.setState({ sidebarPanel: "notifications" });
  });

  it("목록에 없는 글도 알림에서 열고, 창은 닫는다", async () => {
    vi.mocked(api.articles.get).mockResolvedValue({ success: true, data: makeArticle({ id: 77 }) });
    useNotificationStore
      .getState()
      .addNotification({ type: "info", title: "검수", message: "대기", articleId: 77 });
    render(<NotificationsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /검수/ }));
    await waitFor(() => expect(useArticleStore.getState().activeArticle?.id).toBe(77));
    expect(useUIStore.getState().sidebarPanel).toBeNull();
  });

  it("글이 없는 알림은 실행 기록으로 간다", () => {
    useNotificationStore.getState().addNotification({ type: "info", title: "안내", message: "끝", runId: 3 });
    render(<NotificationsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /안내/ }));
    expect(useArticleStore.getState().view).toBe("runs");
    expect(useUIStore.getState().sidebarPanel).toBeNull();
  });

  it("열면 모두 읽은 것이 된다", async () => {
    useNotificationStore.getState().addNotification({ type: "info", title: "완료", message: "끝" });
    render(<NotificationsPanel />);
    await waitFor(() =>
      expect(useNotificationStore.getState().notifications.every((n) => n.read)).toBe(true),
    );
  });
});
