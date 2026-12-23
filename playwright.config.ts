import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3348";
export default defineConfig({
  testDir: "e2e",
  outputDir:
    process.env.AUDIT_MOBILE === "1"
      ? "test-results/lighthouse"
      : "test-results/e2e",
  timeout: process.env.CI ? 150000 : 90000,
  forbidOnly: !!process.env.CI,
  projects: [
    {
      name: "movil",
      use: {
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: "escritorio",
      grep: /@ambos/,
      use: { viewport: { width: 1366, height: 850 } },
    },
  ],
  workers: 1,
  expect: { timeout: process.env.CI ? 30000 : 12000 },
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",

    screenshot: "only-on-failure",
  },
  webServer: {
    timeout: 180000,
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
