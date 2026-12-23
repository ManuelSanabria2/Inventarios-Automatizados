import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/domain/**/*.{ts,tsx}"],
      exclude: ["**/*.test.ts"],
      reporter: ["text", "html", "json-summary"],
      thresholds: { lines: 90 },
    },
  },
});
