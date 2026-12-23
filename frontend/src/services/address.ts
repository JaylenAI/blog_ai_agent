import { articleTitle, useArticleStore } from "../stores/article-store";
import { useUIStore } from "../stores/ui-store";
import { openAddressedArticle } from "./article-actions";
import { formatPlace, parsePlace, type Place } from "./place";

/** 방문 기록 한 칸에 붙여 두는 것. `from` 은 바로 앞 칸의 주소다. */
interface Visit {
  from: string;
}

const APP_TITLE = document.title;

let queued = false;
let steppingBack = false;

function shownPlace(): Place {
  return parsePlace(window.location.search);
}

function currentPlace(): Place {
  return {
    articleId: useArticleStore.getState().activeArticle?.id ?? null,
    panel: useUIStore.getState().sidebarPanel,
  };
}

/** 지금 열어 둔 것을 주소와 탭 이름에 적는다. */
function record(): void {
  queued = false;
  const { activeArticle, opening } = useArticleStore.getState();
  document.title = activeArticle ? `${articleTitle(activeArticle)} · ${APP_TITLE}` : APP_TITLE;
  // 여는 중에는 아직 옮긴 것이 아니다. 다 열리면 다시 불린다.
  if (opening) return;

  const shown = shownPlace();
  const place = currentPlace();
  const from = formatPlace(shown);
  const to = formatPlace(place);
  if (to === from) return;

  // 방금 연 창을 닫았으면 앞 칸으로 돌아간다. 새 칸을 쌓으면 뒤로 갈 때 창이 또 열린다.
  const closedPanel = shown.panel !== null && place.panel === null;
  if (closedPanel && (window.history.state as Visit | null)?.from === to) {
    steppingBack = true;
    window.history.back();
    return;
  }
  const visit: Visit = { from };
  window.history.pushState(visit, "", to || window.location.pathname);
}

/** 한 번에 여러 값이 바뀌어도 방문 기록은 하나만 남긴다. */
function schedule(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(record);
}

/** 주소에 적힌 대로 연다. */
async function apply({ articleId, panel }: Place): Promise<void> {
  const { activeArticle, setActiveArticle, closeGateModal } = useArticleStore.getState();
  const { setSidebarPanel, setPublishKitOpen } = useUIStore.getState();
  closeGateModal();
  setPublishKitOpen(false);
  setSidebarPanel(panel);
  if (articleId === null) setActiveArticle(null);
  else if (articleId !== activeArticle?.id) await openAddressedArticle(articleId);
}

/** 처음 온 방문인지. 새로고침한 화면과 뒤로 돌아온 화면은 아니다. */
export function isFreshVisit(): boolean {
  return window.history.state === null && formatPlace(shownPlace()) === "";
}

/** 주소에 적힌 것을 열고, 이때부터 주소와 화면을 맞춘다. */
export function followAddress(): Promise<void> {
  const opened = apply(shownPlace());
  useArticleStore.subscribe(schedule);
  useUIStore.subscribe(schedule);
  window.addEventListener("popstate", () => {
    if (steppingBack) {
      steppingBack = false;
      schedule();
      return;
    }
    void apply(shownPlace());
  });
  return opened;
}
