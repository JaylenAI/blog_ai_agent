import { defineConfig, devices } from "@playwright/test";

// 쓰던 개발 서버와 겹치지 않는 포트. 시험이 쓰던 글을 건드리지 않게 백엔드도 따로 띄운다.
const PORT = Number(process.env.E2E_PORT ?? 5183);
const API_PORT = Number(process.env.E2E_API_PORT ?? 8001);
const HOST = process.env.E2E_HOST ?? "localhost";
const baseURL = `http://${HOST}:${PORT}`;
const apiURL = `http://127.0.0.1:${API_PORT}`;
const STARTUP_MS = 60_000;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: `uv run python scripts/serve_fake.py --port ${API_PORT}`,
      cwd: "../backend",
      url: `${apiURL}/api/v1/health`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      timeout: STARTUP_MS,
    },
    {
      // strictPort로 지정 포트를 강제 — 점유 시 다른 포트로 밀리지 않고 명확히 실패시킨다.
      command: `pnpm dev --port ${PORT} --strictPort`,
      env: { BACKEND_URL: apiURL },
      url: baseURL,
      timeout: STARTUP_MS,
    },
  ],
});
