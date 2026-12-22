import { expect, it } from "vitest";
import { isStuck, qualityHint } from "./status";

it("solo marca atascada una lectura activa de más de cinco minutos", () => {
  const start = "2026-01-01T00:00:00Z";
  const limit = Date.parse(start) + 300_000;
  expect(isStuck("processing", start, start, limit)).toBe(false);
  expect(isStuck("processing", start, start, limit + 1)).toBe(true);
  expect(isStuck("processing", null, start, limit + 1)).toBe(true);
  expect(isStuck("failed", start, start, limit + 1)).toBe(false);
});

it.each([null, {}, false, { blurry: "false", cropped: false, rotated: false }])(
  "no inventa problemas de calidad para %o",
  (notes) => {
    expect(qualityHint(notes)).toBe("");
  }
);
it.each([
  ["blurry", "borrosa"],
  ["cropped", "recortada"],
  ["rotated", "rotada"],
])("sugiere revisar si se detecta %s", (key, label) => {
  expect(qualityHint({ [key]: true })).toContain(label);
});
it("combina los problemas detectados", () => {
  expect(qualityHint({ blurry: true, cropped: true, rotated: true })).toContain(
    "borrosa, recortada y rotada"
  );
});
