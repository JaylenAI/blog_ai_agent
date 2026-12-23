import { openArticle } from "../../../services/article-actions";
import { useNotificationStore, type Notification } from "../../../stores/notification-store";
import { useUIStore } from "../../../stores/ui-store";

const VISIBLE = 10;

export function NotificationList({ onClose }: { onClose: () => void }) {
  const notifications = useNotificationStore((s) => s.notifications);
  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);

  const open = ({ articleId, runId }: Notification) => {
    if (articleId) void openArticle(articleId);
    else if (runId) setSidebarPanel("pipelines");
    onClose();
  };

  return (
    <div className="sb-notif-panel">
      {notifications.length === 0 && <div className="sb-notif-empty">알림이 없습니다</div>}
      {notifications.slice(0, VISIBLE).map((n) => (
        <button
          key={n.id}
          className={`sb-notif-item ${n.read ? "" : "unread"}`}
          disabled={!n.articleId && !n.runId}
          onClick={() => open(n)}
        >
          <span className="sb-notif-title">{n.title}</span>
          <span className="sb-notif-msg">{n.message}</span>
          <span className="sb-notif-time">{new Date(n.timestamp).toLocaleTimeString("ko-KR")}</span>
        </button>
      ))}
    </div>
  );
}
