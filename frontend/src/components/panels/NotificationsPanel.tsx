import { useEffect, useState } from "react";
import { openArticle } from "../../services/article-actions";
import { formatClock } from "../../services/format-time";
import { openRuns } from "../../services/lists";
import { useNotificationStore, type Notification } from "../../stores/notification-store";
import { useUIStore } from "../../stores/ui-store";
import { EmptyState } from "../common/EmptyState";

export function NotificationsPanel() {
  const notifications = useNotificationStore((s) => s.notifications);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);
  const unread = notifications.filter((n) => !n.read);
  // 여는 순간 읽은 것으로 치되, 무엇이 새 알림이었는지는 창을 닫을 때까지 표시한다.
  const [fresh] = useState(() => new Set(unread.map((n) => n.id)));

  useEffect(() => {
    if (unread.length > 0) markAllRead();
  }, [unread.length, markAllRead]);

  const open = ({ articleId }: Notification) => {
    if (!articleId) return openRuns();
    void openArticle(articleId);
    setSidebarPanel(null);
  };

  if (notifications.length === 0) return <EmptyState>알림이 없습니다</EmptyState>;
  return (
    <ul className="notifications">
      {notifications.map((n) => (
        <li key={n.id}>
          <button
            type="button"
            className={`notification ${fresh.has(n.id) ? "fresh" : ""}`.trim()}
            disabled={!n.articleId && !n.runId}
            onClick={() => open(n)}
          >
            <span className="notification-title">{n.title}</span>
            <span className="notification-message">{n.message}</span>
            <span className="notification-time">{formatClock(n.timestamp)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
