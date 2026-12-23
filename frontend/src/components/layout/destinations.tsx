import type { ReactNode } from "react";
import { PANEL_TITLES, type SidebarPanel } from "../../constants/panels";
import { LIST_VIEWS } from "../../constants/views";
import { showArticle } from "../../services/article-actions";
import { openLibrary, openRuns } from "../../services/lists";
import { articlePlace, type Place } from "../../services/place";
import { EMPTY_LIBRARY_FILTER, EMPTY_RUN_FILTER } from "../../stores/list-store";
import { useUIStore } from "../../stores/ui-store";
import { Icons } from "../common/Icons";

/** 글 말고 갈 수 있는 곳. 사이드바와 빠른 이동이 함께 쓴다. */
export interface Destination {
  id: string;
  label: string;
  icon: ReactNode;
  /** 새 탭에서도 열 수 있는 곳이면 그 주소. */
  place?: Place;
  open: () => void;
}

const panel = (name: SidebarPanel, icon: ReactNode): Destination => ({
  id: name,
  label: PANEL_TITLES[name],
  icon,
  open: () => useUIStore.getState().setSidebarPanel(name),
});

export const NEW_ARTICLE: Destination = {
  id: "new",
  label: "새 글 만들기",
  icon: <Icons.Plus />,
  place: articlePlace(null),
  open: () => showArticle(null),
};

export const NOTIFICATIONS = panel("notifications", <Icons.Inbox />);

export const SECTIONS: readonly { title: string; items: readonly Destination[] }[] = [
  {
    title: "관리",
    items: [
      {
        id: "library",
        label: LIST_VIEWS.library,
        icon: <Icons.Folder />,
        place: { view: "library", filter: EMPTY_LIBRARY_FILTER, panel: null },
        open: () => openLibrary(),
      },
      {
        id: "runs",
        label: LIST_VIEWS.runs,
        icon: <Icons.Layers />,
        place: { view: "runs", filter: EMPTY_RUN_FILTER, panel: null },
        open: () => openRuns(),
      },
    ],
  },
  {
    title: "자동화",
    items: [
      panel("librarians", <Icons.Bot />),
      panel("stages", <Icons.Sparkle />),
      panel("checks", <Icons.Beaker />),
    ],
  },
  {
    title: "설정",
    items: [
      panel("style-guide", <Icons.Hash />),
      panel("tistory", <Icons.Globe />),
      panel("health", <Icons.CheckCircle />),
      panel("settings", <Icons.Cog />),
    ],
  },
];

export const DESTINATIONS: readonly Destination[] = [
  NEW_ARTICLE,
  NOTIFICATIONS,
  ...SECTIONS.flatMap(({ items }) => items),
];
