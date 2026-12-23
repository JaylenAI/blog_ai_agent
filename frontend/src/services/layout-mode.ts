import { LAYOUT_MIN_WIDTH, type LayoutMode, type PanelSide } from "../constants/layout";
import { STORAGE_KEYS } from "../constants/storage";
import { useUIStore } from "../stores/ui-store";
import { readSaved, save } from "./saved";

const QUERIES = (Object.entries(LAYOUT_MIN_WIDTH) as [LayoutMode, number][])
  .sort(([, a], [, b]) => b - a)
  .map(([mode, width]) => ({ mode, query: window.matchMedia(`(min-width: ${width}px)`) }));

/** 손가락으로 쓰는 기기. 마우스가 주된 노트북은 터치 화면이 있어도 해당하지 않는다. */
const FINGER = window.matchMedia("(pointer: coarse)");

function apply(): void {
  const mode = QUERIES.find(({ query }) => query.matches)?.mode ?? "narrow";
  document.documentElement.dataset.layout = mode;
  document.documentElement.toggleAttribute("data-touch", mode === "narrow" || FINGER.matches);
  useUIStore.getState().setLayout(mode);
}

/** 접어 둔 옆 칸은 다음에 열 때도 접혀 있다. */
function keepDocked(): void {
  const saved = readSaved(STORAGE_KEYS.docked) as Partial<Record<PanelSide, unknown>> | null;
  useUIStore.setState({
    docked: { sidebar: saved?.sidebar !== false, run: saved?.run !== false },
  });
  useUIStore.subscribe((now, before) => {
    if (now.docked !== before.docked) save(STORAGE_KEYS.docked, now.docked);
  });
}

/** 화면 폭에 맞는 배치를 정하고, 폭이 바뀌면 다시 정한다. 처음 그리기 전에 부른다. */
export function watchLayout(): void {
  keepDocked();
  for (const query of [...QUERIES.map(({ query }) => query), FINGER]) {
    query.addEventListener("change", apply);
  }
  apply();
}
