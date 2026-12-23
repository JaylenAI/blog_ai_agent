import type { Plugin } from "vite";
import { STORAGE_KEYS } from "../src/constants/storage";

/**
 * 첫 그림이 그려지기 전에 테마를 정한다. 앱 파일을 받은 뒤에 정하면 어두운 테마를 고른
 * 사람에게 흰 화면이 먼저 번쩍인다.
 */
const SCRIPT = `(() => {
  let theme = null;
  try { theme = JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEYS.theme)})); } catch {}
  if (theme !== "light" && theme !== "dark") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
})();`;

export function themeBoot(): Plugin {
  return {
    name: "theme-boot",
    transformIndexHtml: () => [{ tag: "script", children: SCRIPT, injectTo: "head-prepend" }],
  };
}
