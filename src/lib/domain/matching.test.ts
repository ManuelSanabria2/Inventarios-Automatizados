import { describe, expect, it } from "vitest";
import { recommendedSettings } from "../settings-schema";
import {
  compareMeasures,
  extractMeasures,
  resolveLine,
  type DbCandidate,
  type CodeMaterial,
} from "./matching";

const active: CodeMaterial = {
  id: "uno",
  name: "Manguera 1/2",
  code: "MAN-012",
  unit: "m",
  is_active: true,
};
const byCode = new Map([[active.code, active]]);
const settings = recommendedSettings;
const hit = (patch: Partial<DbCandidate> = {}): DbCandidate => ({
  material_id: "uno",
  code: active.code,
  name: active.name,
  unit: "m",
  score: 0.9,
  matched_on: "name",
  ...patch,
});
const other = hit({
  code: "A-10",
  material_id: "dos",
  name: "Manguera de gas 1/2",
});
const resolve = (raw: string, candidates: DbCandidate[]) =>
  resolveLine(raw, candidates, byCode, settings);

describe("medidas", () => {
  it.each([
    ['Codo 1/2"', ["1/2"]],
    ["1/2 pulg", ["1/2"]],
    ["½", ["1/2"]],
    ["3/4 PULGADAS", ["3/4"]],
    ["Manguera ¾”", ["3/4"]],
    ["⅜", ["3/8"]],
    ["50m", ["50m"]],
    ["50 mts", ["50m"]],
    ["50 metros", ["50m"]],
    ["Ø20", ["20"]],
    ["Ø20mm", ["20mm"]],
    ["20x1/2", ["1/2", "20"]],
    ["20 mm X 1 / 2", ["1/2", "20mm"]],
    ["20×25 mm", ["20", "25mm"]],
    ["TE 1/2 x 1/2 x 3/4", ["1/2", "3/4"]],
    ["2in", ["2in"]],
    ['2"', ["2in"]],
    ["1,50 m", ["1.5m"]],
    ["0002.00 metros", ["2m"]],
    ["20 milímetros", ["20mm"]],
    ["tubo 20mmx50m", ["20mm", "50m"]],
    ["codo 90°", ["90"]],
    ["PVC20mm", ["20mm"]],
    ["T1/2", ["1/2"]],
    ["Manguera3 / 8", ["3/8"]],
    ["Tubo25 mm x 1/2", ["1/2", "25mm"]],
    ["1/2plg", ["1/2"]],
    ["ABC123", []],
    ["sin calibre", []],
  ] as const)("extrae %s en orden y sin repetir", (raw, expected) => {
    expect([...extractMeasures(raw)]).toEqual(expected);
  });
  it.each([
    ['T P a P 1/2"', "Te polietileno a polietileno 1/2 pulg", "equal"],
    ["Ø20 x 1/2", "1/2 x 20", "equal"],
    ["1/2", "3/4", "different"],
    ["20 mm", "20 m", "different"],
    ["20 mm 50 m", "20 mm", "different"],
    ["50 metros", "50 mts", "equal"],
    ["Codo", "Codo 1/2", "unknown"],
    ["1/2", "", "unknown"],
    ["", "", "unknown"],
  ] as const)("compara %s con %s", (a, b, expected) => {
    expect(compareMeasures(a, b)).toBe(expected);
    expect(compareMeasures(extractMeasures(b), extractMeasures(a))).toBe(
      expected
    );
  });
});

describe("resolución", () => {
  it("reconoce un código rodeado de signos en medio de la línea sin una coincidencia trigram", () => {
    expect(resolve("Usar (MAN-012), por favor", [])).toMatchObject({
      materialId: "uno",
      method: "code",
      score: 1,
      status: "ok",
      flags: [],
    });
  });
  it("el código gana a un alias exacto de otro material", () => {
    expect(
      resolve("pieza MAN-012 en obra", [
        { ...other, matched_on: "alias", score: 1 },
      ])
    ).toMatchObject({ materialId: "uno", method: "code" });
  });
  it.each(["MAN-0123", "ZMAN-012", "MAN-012-A", "man-012"])(
    "evita código parcial o con mayúsculas diferentes %s",
    (raw) => {
      expect(resolve(raw, []).status).toBe("unmatched");
    }
  );
  it("toma un alias exacto aunque no se parezca al nombre", () => {
    expect(
      resolve("flexible", [
        hit({ matched_on: "alias", score: 1, exact_alias: true }),
      ])
    ).toMatchObject({ method: "alias", materialId: "uno" });
  });
  it("la igualdad de trigramas por sí sola no prueba la igualdad del alias", () => {
    expect(
      resolve("flex. azul", [
        hit({ matched_on: "alias", score: 1, exact_alias: false }),
      ]).method
    ).toBe("similarity");
  });
  it("nombre exacto con tildes, espacios y mayúsculas distintas", () => {
    expect(resolve(" MÁNGUERA   1/2 ", [hit({ score: 0.2 })])).toMatchObject({
      method: "name",
      materialId: "uno",
      score: 1,
    });
  });
  it("usa el puntaje de base de datos cuando el nombre no es idéntico", () => {
    expect(resolve("Mangera", [hit({ score: 0.72 })])).toMatchObject({
      method: "similarity",
      score: 0.72,
      materialId: null,
      status: "needs_review",
    });
  });
  it("resuelve una abreviatura aprendida cuando las medidas son equivalentes", () => {
    const tee = hit({
      ...other,
      name: "Te polietileno a polietileno 1/2 pulg",
      matched_on: "alias",
      exact_alias: true,
      score: 1,
    });
    expect(resolve('T P a P 1/2"', [tee])).toMatchObject({
      status: "ok",
      materialId: "dos",
      method: "alias",
      flags: [],
    });
  });
  it("no penaliza una medida ausente", () => {
    expect(resolve("Manguera", [hit()])).toMatchObject({
      score: 0.9,
      materialId: "uno",
      status: "ok",
      flags: [],
    });
  });
  it("la discrepancia de calibre impide asignar incluso con un umbral inferior al tope", () => {
    const bad = hit({ name: "Manguera 3/4", material_id: "tres", code: "M3" });
    for (const threshold of [0.2, 0.6, 0.85]) {
      const result = resolveLine("Manguera 1/2", [bad], new Map(), {
        match_auto_threshold: threshold,
        match_review_threshold: 0.1,
      });
      expect(result).toMatchObject({
        score: 0.6,
        materialId: null,
        status: "needs_review",
        flags: ["DIMENSION_MISMATCH"],
      });
      expect(result.candidates[0]?.score).toBe(0.6);
    }
  });
  it.each([
    ["PVC20mm", "PVC25mm"],
    ["T1/8", "T3/8"],
    ["Reducción20mm x 1/2", "Reducción25mm x 1/2"],
  ])("no automatiza un alias con calibre pegado al nombre %s", (raw, name) => {
    const candidate = hit({
      name,
      material_id: "otro",
      code: "OTRO",
      matched_on: "alias",
      exact_alias: true,
      score: 1,
    });
    expect(resolve(raw, [candidate])).toMatchObject({
      materialId: null,
      flags: ["DIMENSION_MISMATCH"],
      status: "needs_review",
      score: 0.6,
    });
  });
  it("un código exacto no evita revisar una dimensión incompatible", () => {
    expect(resolve("MAN-012 Manguera 3/4", [])).toMatchObject({
      score: 0.6,
      method: "code",
      materialId: null,
      status: "needs_review",
    });
  });
  it("no trata los dígitos de un código como otra dimensión", () => {
    expect(resolve("MAN-012 Manguera 1/2", []).status).toBe("ok");
  });
  it.each(["MAN-3/4", "MAN-20mm"])(
    "un calibre explícito en el código %s sigue siendo crítico",
    (code) => {
      const result = resolveLine(
        code,
        [],
        new Map([[code, { ...active, code }]]),
        settings
      );
      expect(result).toMatchObject({
        status: "needs_review",
        materialId: null,
        flags: ["DIMENSION_MISMATCH"],
      });
    }
  );
  it("un alias exacto no puede ocultar el calibre del material", () => {
    expect(
      resolve("Tubo 3/4", [hit({ matched_on: "alias", score: 1 })])
    ).toMatchObject({
      materialId: null,
      score: 0.6,
      flags: ["DIMENSION_MISMATCH"],
    });
  });
  it("el tope no incrementa un puntaje que ya era bajo", () => {
    expect(resolve("Manguera 3/4", [hit({ score: 0.4 })])).toMatchObject({
      score: 0.4,
      status: "unmatched",
    });
  });
  it("selecciona el calibre compatible tras limitar el puntaje del otro candidato", () => {
    const correct = { ...other, name: "Tubo 3/4", score: 0.86 };
    expect(
      resolve("Manguera 3/4", [hit({ score: 0.99 }), correct])
    ).toMatchObject({ materialId: "dos", flags: [] });
  });
  it("un empate exige revisión y conserva el orden por código", () => {
    const result = resolve("Flexible", [hit(), other]);
    expect(result).toEqual(resolve("Flexible", [other, hit()]));
    expect(result).toMatchObject({ materialId: null, status: "needs_review" });
    expect(result.candidates.map((c) => c.code)).toEqual(["A-10", "MAN-012"]);
  });
  it("deduplica y devuelve como máximo tres materiales", () => {
    const result = resolve("Flexible", [
      hit(),
      hit(),
      other,
      ...["B", "C", "D"].map((code) =>
        hit({ material_id: code, code, score: 0.7 })
      ),
    ]);
    expect(result.candidates.map((c) => c.code)).toEqual([
      "A-10",
      "MAN-012",
      "B",
    ]);
  });
  it.each([
    [0.85, "ok"],
    [0.8499, "needs_review"],
    [0.5, "needs_review"],
    [0.49, "unmatched"],
  ] as const)("aplica el umbral con %s", (score, status) => {
    expect(resolve("Tubo", [hit({ score })]).status).toBe(status);
  });
  it("respeta umbrales por organización", () => {
    expect(
      resolveLine("Flexible", [hit()], byCode, {
        match_auto_threshold: 0.98,
        match_review_threshold: 0.91,
      }).status
    ).toBe("unmatched");
  });
  it.each(["", "  ", "???", "[ilegible]", "No se lee"])(
    "no usa sugerencias para %s",
    (raw) => {
      expect(resolve(raw, [hit()])).toMatchObject({
        materialId: null,
        candidates: [],
        score: 0,
        status: "unmatched",
        method: null,
      });
    }
  );
  it("el texto que Gemini marcó ilegible requiere intervención incluso con código", () => {
    expect(
      resolveLine("MAN-012", [], byCode, settings, "illegible")
    ).toMatchObject({ materialId: null, status: "needs_review" });
  });
  it("un material desactivado no se elige por código, alias ni nombre", () => {
    const disabled = new Map([[active.code, { ...active, is_active: false }]]);
    for (const raw of ["MAN-012", "flexible", "Manguera 1/2"])
      expect(
        resolveLine(
          raw,
          [hit({ matched_on: "alias", score: 1 })],
          disabled,
          settings
        ).candidates
      ).toEqual([]);
    expect(
      resolve("Manguera 1/2", [hit({ is_active: false })]).candidates
    ).toEqual([]);
  });
});
