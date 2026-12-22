import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3348";
export default defineConfig({
  testDir: "e2e",
  timeout: 60000,
  workers: 1,
  expect: { timeout: 10000 },
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next ${process.env.DASHBOARD_PRODUCTION === "1" ? "start" : "dev"} --hostname 127.0.0.1 --port 3348`,
    url: baseURL + "/login",
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54590",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-public-test",
      GEMINI_API_KEY: "local-test-only",
      INVENTORY_TEST_EXTRACTION: "playwright",
      SITE_URL: baseURL,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
