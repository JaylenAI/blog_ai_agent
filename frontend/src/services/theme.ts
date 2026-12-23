import { STORAGE_KEYS } from "../constants/storage";
import { useUIStore, type Theme } from "../stores/ui-store";
import { revealFrom, type Point } from "./motion";
import { readSaved, save } from "./saved";

/** 사람이 고른 테마. 다음에 열 때도 쓴다. */
export function chooseTheme(theme: Theme, from: Point): void {
  save(STORAGE_KEYS.theme, theme);
  revealFrom(from, () => useUIStore.getState().setTheme(theme));
}

/** 처음 테마는 index.html 의 스크립트가 정한다. 고른 적이 없으면 운영체제 설정을 따라 바뀐다. */
export function watchTheme(): void {
  const { dataset } = document.documentElement;
  useUIStore.subscribe(({ theme }) => {
    dataset.theme = theme;
  });
  useUIStore.getState().setTheme(dataset.theme === "dark" ? "dark" : "light");

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ({ matches }) => {
    if (readSaved(STORAGE_KEYS.theme) === null) {
      useUIStore.getState().setTheme(matches ? "dark" : "light");
    }
  });
}
