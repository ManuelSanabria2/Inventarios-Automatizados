import { expect, it } from "vitest";
import { isStuck } from "./status";

it("solo marca atascada una lectura activa de más de cinco minutos", () => {
  const start = "2026-01-01T00:00:00Z";
  const limit = Date.parse(start) + 300_000;
  expect(isStuck("processing", start, start, limit)).toBe(false);
  expect(isStuck("processing", start, start, limit + 1)).toBe(true);
  expect(isStuck("processing", null, start, limit + 1)).toBe(true);
  expect(isStuck("failed", start, start, limit + 1)).toBe(false);
});
