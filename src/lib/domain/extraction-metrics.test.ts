import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  measure,
  metrics,
  normalizeText,
  referenceSchema,
  sumCounts,
} from "./extraction-metrics";
import { report } from "../../../scripts/eval-report";

const line = (description: string, quantity: number | null = 1) => ({
  description,
  quantity,
  unit: "m",
});
const real = Array.from({ length: 10 }, (_, i) => line("Tubo " + i));

it("encontrar ocho de diez da recall 0,8 y precisión 1", () => {
  expect(metrics(measure(real, real.slice(0, 8)).counts)).toEqual({
    recall: 0.8,
    precision: 1,
    quantity: 1,
    description: 1,
  });
});
it("un ítem inventado reduce la precisión", () => {
  expect(metrics(measure(real.slice(0, 8), real).counts).precision).toBe(0.8);
});
it("cada lectura solo se usa una vez aunque haya descripciones idénticas", () => {
  const { counts, differences } = measure(
    [line("Tee"), line("Tee")],
    [line("Tee")]
  );
  expect(counts.found).toBe(1);
  expect(differences[0]?.reason).toBe("Omitida");
});
it("separa una transcripción parecida de un acierto exacto y detecta error de cantidad", () => {
  const { counts } = measure(
    [line("Manguera", 1.5), line("Válvula")],
    [line("valvula"), line("Mangera", 15)]
  );
  expect(metrics(counts)).toEqual({
    recall: 1,
    precision: 1,
    quantity: 0.5,
    description: 0.5,
  });
});
it("una medida distinta no se empareja por parecido", () => {
  expect(
    measure(
      [line("Tubería galvanizada 3/4")],
      [line("Tubería galvanizada 1/4")]
    ).counts.found
  ).toBe(0);
});
it("prioriza la coincidencia exacta aunque llegue después", () => {
  const { differences } = measure(
    [line("Manguera")],
    [line("Mangera", 15), line("Manguera")]
  );
  expect(differences).toEqual([{ reason: "Extra", read: line("Mangera", 15) }]);
});
it("distingue cantidades ausentes y tolera redondeos mínimos", () => {
  const { counts } = measure(
    [line("Tubo"), line("Tee")],
    [line("Tubo", null), line("Tee", 1.0001)]
  );
  expect(metrics(counts).quantity).toBe(0.5);
});
it("usa totales de líneas, sin promediar porcentajes por documento", () => {
  const counts = sumCounts([
    measure(real, real).counts,
    measure([line("Tee")], []).counts,
  ]);
  expect(metrics(counts).recall).toBeCloseTo(10 / 11);
});
it("no inventa porcentajes sin denominador", () => {
  expect(metrics(measure([], []).counts)).toEqual({
    recall: null,
    precision: null,
    quantity: null,
    description: null,
  });
});
it("compara los ejemplos de la prueba SQL de normalización", () => {
  const sql = readFileSync("supabase/tests/normalize_text.sql", "utf8");
  const cases = [...sql.matchAll(/\(E?'([^']*)', '([^']*)'\)/g)];
  expect(cases).toHaveLength(18);
  for (const [, raw, expected] of cases)
    expect(
      normalizeText(
        raw!
          .replaceAll("\\t", "\t")
          .replaceAll("\\n", "\n")
          .replaceAll("\\r", "\r")
      )
    ).toBe(expected);
});
it("valida la referencia sin exigir el campo opcional de legibilidad", () => {
  expect(referenceSchema.safeParse({ header: {}, lines: real }).success).toBe(
    true
  );
  expect(
    referenceSchema.safeParse({
      header: {},
      lines: [{ description: "X", quantity: "1,5" }],
    }).success
  ).toBe(false);
});
it("el informe separa las hojas legibles y muestra diferencias escapadas", () => {
  const output = report(
    [
      { name: "a.pdf", legible: true, ...measure(real, real) },
      { name: "b.png", legible: false, ...measure([line("a|b")], []) },
    ],
    { now: "hoy", model: "demo", mode: "test" }
  );
  expect(output).toContain("Solo legibles (1)** | — | 10 | 10 | 10");
  expect(output).toContain("a\\|b");
});
