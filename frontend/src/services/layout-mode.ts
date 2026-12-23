import { LAYOUT_MIN_WIDTH, type LayoutMode } from "../constants/layout";
import { useUIStore } from "../stores/ui-store";

const QUERIES = (Object.entries(LAYOUT_MIN_WIDTH) as [LayoutMode, number][])
  .sort(([, a], [, b]) => b - a)
  .map(([mode, width]) => ({ mode, query: window.matchMedia(`(min-width: ${width}px)`) }));

function apply(): void {
  const mode = QUERIES.find(({ query }) => query.matches)?.mode ?? "narrow";
  document.documentElement.dataset.layout = mode;
  useUIStore.getState().setLayout(mode);
}

/** 화면 폭에 맞는 배치를 정하고, 폭이 바뀌면 다시 정한다. 처음 그리기 전에 부른다. */
export function watchLayout(): void {
  for (const { query } of QUERIES) query.addEventListener("change", apply);
  apply();
}
