import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { version } from "./package.json";
import { themeBoot } from "./vite/theme-boot";

const DEFAULT_BACKEND_URL = "http://localhost:8000";

export default defineConfig(({ mode }) => {
  // 백엔드를 다른 포트에 띄우고 개발할 때 BACKEND_URL 로 바꾼다.
  const { BACKEND_URL = DEFAULT_BACKEND_URL } = loadEnv(mode, ".", "BACKEND_");
  return {
    plugins: [react(), tailwindcss(), themeBoot()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: BACKEND_URL,
          changeOrigin: true,
          timeout: 0,
          proxyTimeout: 0,
        },
      },
    },
  };
});
