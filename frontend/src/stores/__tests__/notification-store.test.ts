import { describe, it, expect, beforeEach } from "vitest";
import { useNotificationStore } from "../notification-store";
import { act } from "@testing-library/react";

beforeEach(() => {
  act(() => useNotificationStore.setState({ notifications: [] }));
});

describe("useNotificationStore", () => {
  it("starts with empty notifications", () => {
    expect(useNotificationStore.getState().notifications).toEqual([]);
  });

  it("addNotification adds to front with generated id and timestamp", () => {
    act(() =>
      useNotificationStore.getState().addNotification({
        type: "gate",
        title: "아웃라인 검수",
        message: "검수 대기",
      }),
    );
    const notifs = useNotificationStore.getState().notifications;
    expect(notifs).toHaveLength(1);
    expect(notifs[0].type).toBe("gate");
    expect(notifs[0].title).toBe("아웃라인 검수");
    expect(notifs[0].read).toBe(false);
    expect(notifs[0].id).toBeTruthy();
    expect(notifs[0].timestamp).toBeGreaterThan(0);
  });

  it("addNotification prepends (newest first)", () => {
    act(() => {
      useNotificationStore.getState().addNotification({
        type: "info",
        title: "First",
        message: "msg1",
      });
      useNotificationStore.getState().addNotification({
        type: "complete",
        title: "Second",
        message: "msg2",
      });
    });
    const notifs = useNotificationStore.getState().notifications;
    expect(notifs[0].title).toBe("Second");
    expect(notifs[1].title).toBe("First");
  });

  it("caps at 50 notifications", () => {
    act(() => {
      for (let i = 0; i < 55; i++) {
        useNotificationStore.getState().addNotification({
          type: "info",
          title: `N${i}`,
          message: `msg${i}`,
        });
      }
    });
    expect(useNotificationStore.getState().notifications).toHaveLength(50);
  });

  it("markAllRead marks everything", () => {
    act(() => {
      useNotificationStore.getState().addNotification({
        type: "gate",
        title: "G",
        message: "g",
      });
      useNotificationStore.getState().addNotification({
        type: "complete",
        title: "C",
        message: "c",
      });
    });
    act(() => useNotificationStore.getState().markAllRead());
    const allRead = useNotificationStore
      .getState()
      .notifications.every((n) => n.read);
    expect(allRead).toBe(true);
  });

  it("preserves optional fields (articleId, runId)", () => {
    act(() =>
      useNotificationStore.getState().addNotification({
        type: "gate",
        title: "Gate",
        message: "msg",
        articleId: 5,
        runId: 10,
      }),
    );
    const n = useNotificationStore.getState().notifications[0];
    expect(n.articleId).toBe(5);
    expect(n.runId).toBe(10);
  });
});
