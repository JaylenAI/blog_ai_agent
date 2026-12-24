import { expect, test } from "@playwright/test";
import { probeLayout } from "./layout-probe";
import { mockFilledBackend } from "./library-backend";

const VIEWPORTS = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
] as const;

const SCREENS = [
  { name: "새 글", path: "/", ready: ".launcher" },
  { name: "글", path: "/?article=1", ready: ".markdown-body h2" },
  { name: "글 보관함", path: "/?view=library", ready: ".list-table tbody tr" },
  { name: "실행 기록", path: "/?view=runs", ready: ".list-table tbody tr" },
  { name: "설정", path: "/?panel=settings", ready: "dialog[open] input" },
] as const;

/** 창이 열리는 움직임이 끝난 뒤에 잰다. */
const SETTLE_MS = 300;

for (const [width, height] of VIEWPORTS) {
  test(`${width}×${height} 에서 모든 단추에 닿고 스크롤이 겹치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockFilledBackend(page);
    for (const { name, path, ready } of SCREENS) {
      await page.goto(path);
      await page.locator(ready).first().waitFor();
      await page.waitForTimeout(SETTLE_MS);
      expect(await page.evaluate(probeLayout), name).toEqual({
        overflow: 0,
        nestedScroll: [],
        unreachable: [],
      });
    }
  });
}
