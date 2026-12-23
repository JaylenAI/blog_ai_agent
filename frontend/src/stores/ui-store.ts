import { create } from "zustand";
import type { SidebarPanel } from "./app-store";

type Theme = "light" | "dark";
type Density = "compact" | "default" | "spacious";

export interface UserProfile {
  displayName: string;
  blogUrl: string;
  workspaceName: string;
  avatarInitials: string;
}

interface UIState {
  sidebarOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: "pipeline" | "references" | "validation" | "history";
  theme: Theme;
  density: Density;
  accentHue: number;
  sidebarPanel: SidebarPanel;
  publishKitOpen: boolean;
  /** 편집 중인 초안. 키는 글 id — 글을 옮겨 다녀도 초안이 다른 글에 섞이지 않는다. */
  editDrafts: Readonly<Record<number, string>>;
  userProfile: UserProfile;

  toggleSidebar: () => void;
  toggleRightPanel: () => void;
  setRightPanelTab: (tab: UIState["rightPanelTab"]) => void;
  setTheme: (theme: Theme) => void;
  setDensity: (density: Density) => void;
  setAccentHue: (hue: number) => void;
  setSidebarPanel: (panel: SidebarPanel) => void;
  setPublishKitOpen: (open: boolean) => void;
  setEditDraft: (articleId: number, draft: string) => void;
  discardEditDraft: (articleId: number) => void;
  setUserProfile: (profile: Partial<UserProfile>) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  rightPanelOpen: true,
  rightPanelTab: "pipeline",
  theme: (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light") as Theme,
  density: "default" as Density,
  accentHue: 255,
  sidebarPanel: null,
  publishKitOpen: false,
  editDrafts: {},
  userProfile: {
    displayName: "Jaylen H.",
    blogUrl: "jaylenhan.tistory.com",
    workspaceName: "AI의 정석",
    avatarInitials: "JH",
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  setRightPanelTab: (tab) => set({ rightPanelTab: tab }),
  setTheme: (theme) => set({ theme }),
  setDensity: (density) => set({ density }),
  setAccentHue: (hue) => set({ accentHue: hue }),
  setSidebarPanel: (panel) =>
    set((s) => ({ sidebarPanel: s.sidebarPanel === panel ? null : panel })),
  setPublishKitOpen: (open) => set({ publishKitOpen: open }),
  setEditDraft: (articleId, draft) =>
    set((s) => ({ editDrafts: { ...s.editDrafts, [articleId]: draft } })),
  discardEditDraft: (articleId) =>
    set((s) => {
      const rest = { ...s.editDrafts };
      delete rest[articleId];
      return { editDrafts: rest };
    }),
  setUserProfile: (profile) =>
    set((s) => ({ userProfile: { ...s.userProfile, ...profile } })),
}));
