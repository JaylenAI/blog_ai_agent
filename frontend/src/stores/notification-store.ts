import { create } from "zustand";

export interface Notification {
  id: number;
  type: "gate" | "complete" | "error" | "info";
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  articleId?: number;
  runId?: number;
}

interface NotificationState {
  notifications: Notification[];
  addNotification: (n: Omit<Notification, "id" | "timestamp" | "read">) => void;
  markAllRead: () => void;
}

const MAX_KEPT = 50;
let lastId = 0;

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],

  addNotification: (n) =>
    set((s) => ({
      notifications: [
        {
          ...n,
          id: ++lastId,
          timestamp: Date.now(),
          read: false,
        },
        ...s.notifications,
      ].slice(0, MAX_KEPT),
    })),

  markAllRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),
}));
