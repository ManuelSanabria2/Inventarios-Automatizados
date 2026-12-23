import { spawnSync } from "node:child_process";

// Mismo origen que el transporte de Playwright. Nunca incorpora claves del proyecto.
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54590",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-public-test",
  GEMINI_API_KEY: "local-test-only",
  SITE_URL: "http://127.0.0.1:3348",
  NEXT_TELEMETRY_DISABLED: "1",
  AUDIT_MOBILE: "1",
  DASHBOARD_PRODUCTION: "1",
};
for (const args of [
  ["node_modules/next/dist/bin/next", "build"],
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--project=movil",
    "--grep",
    "Lighthouse móvil",
  ],
]) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
