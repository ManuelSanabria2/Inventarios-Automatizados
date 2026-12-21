import { it, expect } from "vitest";
import { settingsSchema, recommendedSettings } from "./settings-schema";
const valid = { ...recommendedSettings, company: "Empresa", fullName: "Ana" };
it("acepta los recomendados, límites y decimales con coma", () => {
  expect(settingsSchema.parse(valid)).toEqual(valid);
  expect(
    settingsSchema.parse({
      ...valid,
      match_auto_threshold: 1,
      match_review_threshold: 0,
      low_confidence_threshold: "0,75",
      outlier_factor: 1,
      outlier_min_samples: "1",
    }).low_confidence_threshold
  ).toBe(0.75);
});
it.each([
  "match_auto_threshold",
  "match_review_threshold",
  "low_confidence_threshold",
])("controla rango y formato de %s", (key) => {
  for (const value of [-0.1, 1.01, NaN, Infinity, "", "  ", "0,4,5", null])
    expect(settingsSchema.safeParse({ ...valid, [key]: value }).success).toBe(
      false
    );
});
it.each([
  { match_auto_threshold: 0.5 },
  { match_auto_threshold: 0.3 },
  { outlier_factor: 0.9 },
  { outlier_min_samples: 0 },
  { outlier_min_samples: 1.5 },
  { company: " " },
  { fullName: "" },
])("rechaza %o", (changes) => {
  expect(settingsSchema.safeParse({ ...valid, ...changes }).success).toBe(
    false
  );
});
