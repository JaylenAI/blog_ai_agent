import { create } from "zustand";
import { DOCKED_SIDES, type LayoutMode, type PanelSide } from "../constants/layout";
import type { SidebarPanel } from "../constants/panels";

export type Theme = "light" | "dark";
export type RunPanelTab = "pipeline" | "references" | "validation" | "history";

interface UIState {
  layout: LayoutMode;
  /** 본문 옆에 붙어 있을 때 펼쳐 두었는지. 서랍으로 여는 배치에서는 쓰지 않는다. */
  docked: Readonly<Record<PanelSide, boolean>>;
  /** 서랍으로 연 칸. 한 번에 하나만 열린다. */
  drawer: PanelSide | null;
  runPanelTab: RunPanelTab;
  theme: Theme;
  sidebarPanel: SidebarPanel | null;
  publishKitOpen: boolean;
  /** 빠른 이동 창. */
  quickOpen: boolean;
  /** 편집 중인 초안. 키는 글 id — 글을 옮겨 다녀도 초안이 다른 글에 섞이지 않는다. */
  editDrafts: Readonly<Record<number, string>>;

  setLayout: (layout: LayoutMode) => void;
  togglePanel: (side: PanelSide) => void;
  closeDrawer: () => void;
  setRunPanelTab: (tab: RunPanelTab) => void;
  /** 실행 정보 칸을 열고 그 탭을 보여 준다. */
  showRunPanel: (tab: RunPanelTab) => void;
  setTheme: (theme: Theme) => void;
  setSidebarPanel: (panel: SidebarPanel | null) => void;
  setPublishKitOpen: (open: boolean) => void;
  setQuickOpen: (open: boolean) => void;
  setEditDraft: (articleId: number, draft: string) => void;
  discardEditDraft: (articleId: number) => void;
}

type PanelState = Pick<UIState, "layout" | "docked" | "drawer">;

export function isDocked({ layout }: Pick<UIState, "layout">, side: PanelSide): boolean {
  return DOCKED_SIDES[layout].includes(side);
}

export function isPanelOpen(state: PanelState, side: PanelSide): boolean {
  return isDocked(state, side) ? state.docked[side] : state.drawer === side;
}

function setPanel(state: PanelState, side: PanelSide, open: boolean): Partial<PanelState> {
  if (isDocked(state, side)) return { docked: { ...state.docked, [side]: open } };
  return { drawer: open ? side : null };
}

export const useUIStore = create<UIState>((set) => ({
  layout: "wide",
  docked: { sidebar: true, run: true },
  drawer: null,
  runPanelTab: "pipeline",
  theme: "light",
  sidebarPanel: null,
  publishKitOpen: false,
  quickOpen: false,
  editDrafts: {},

  setLayout: (layout) => set((s) => (s.layout === layout ? s : { layout, drawer: null })),
  togglePanel: (side) => set((s) => setPanel(s, side, !isPanelOpen(s, side))),
  closeDrawer: () => set({ drawer: null }),
  setRunPanelTab: (tab) => set({ runPanelTab: tab }),
  showRunPanel: (tab) => set((s) => ({ runPanelTab: tab, ...setPanel(s, "run", true) })),
  setTheme: (theme) => set({ theme }),
  // 창을 열면 그 창을 연 서랍은 닫는다.
  setSidebarPanel: (panel) => set({ sidebarPanel: panel, drawer: null }),
  setPublishKitOpen: (open) => set({ publishKitOpen: open }),
  setQuickOpen: (open) => set({ quickOpen: open, drawer: null }),
  setEditDraft: (articleId, draft) =>
    set((s) => ({ editDrafts: { ...s.editDrafts, [articleId]: draft } })),
  discardEditDraft: (articleId) =>
    set((s) => {
      const rest = { ...s.editDrafts };
      delete rest[articleId];
      return { editDrafts: rest };
    }),
}));
