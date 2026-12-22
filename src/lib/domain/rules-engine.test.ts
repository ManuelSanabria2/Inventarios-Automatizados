import { it, expect } from "vitest";
import {
  evaluateRules,
  type MaterialRule,
  type RuleLine,
} from "./rules-engine";
import { describeRule, ruleFields, storedRule, previewRule } from "./rule-form";

const tee = crypto.randomUUID(),
  hose = crypto.randomUUID(),
  elbow = crypto.randomUUID(),
  clip = crypto.randomUUID();
const catalog = new Map([
  [tee, { name: "T de P a P", unit: "und", category: "Conexiones" }],
  [hose, { name: 'Manguera 1/2"', unit: "m", category: "Mangueras" }],
  [elbow, { name: "Codo", unit: "und", category: "Conexiones" }],
  [clip, { name: "Abrazadera", unit: "und", category: null }],
]);
const fixed: MaterialRule = {
  id: crypto.randomUUID(),
  name: "T con manguera",
  is_active: true,
  trigger_material_id: tee,
  trigger_category: null,
  required_material_id: hose,
  mode: "min_fixed",
  value: 3,
  severity: "warning",
  message: null,
};
const per: MaterialRule = { ...fixed, mode: "per_trigger_unit" };
const category: MaterialRule = {
  ...fixed,
  trigger_material_id: null,
  trigger_category: "Conexiones",
};
const line = (
  id: string | null,
  quantity: number | null = 1,
  status = "ok"
): RuleLine => ({ material_id: id, quantity, status });
const run = (lines: RuleLine[], rule: MaterialRule = fixed) =>
  evaluateRules(lines, [rule], catalog);

it("informa todos los datos para el contratista y la futura corrección", () => {
  expect(run([line(tee)])).toEqual([
    {
      code: "RULE_MISSING_DEPENDENCY",
      ruleId: fixed.id,
      ruleName: fixed.name,
      severity: "warning",
      requiredMaterialId: hose,
      requiredMaterialName: 'Manguera 1/2"',
      unit: "m",
      requiredQuantity: 3,
      presentQuantity: 0,
      missingQuantity: 3,
      message: 'Falta Manguera 1/2" (faltan 3 m)',
    },
  ]);
});
it("el mínimo fijo no se multiplica al repetir el disparador", () => {
  expect(
    run([line(tee, 4), line(tee, 2), line(hose, 1)])[0]?.missingQuantity
  ).toBe(2);
});
it("suma las dos líneas repetidas antes de multiplicar", () => {
  const same = line(tee, 2);
  expect(run([same, same, line(hose, 1)], per)[0]).toMatchObject({
    requiredQuantity: 12,
    missingQuantity: 11,
  });
});
it("por categoría acepta cualquier miembro", () => {
  expect(run([line(elbow)], category)).toHaveLength(1);
});
it("por categoría suma materiales diferentes en modo proporcional", () => {
  expect(
    run([line(tee, 2), line(elbow), line(clip, 2), line(hose, 1)], {
      ...category,
      mode: "per_trigger_unit",
    })[0]?.missingQuantity
  ).toBe(8);
});
it("no dispara fuera de la categoría", () =>
  expect(run([line(clip)], category)).toEqual([]));
it("no se activa en una hoja vacía", () => expect(run([])).toEqual([]));
it("no se activa al faltar el disparador", () =>
  expect(run([line(hose), line(elbow)])).toEqual([]));
it("la cantidad exacta cumple", () =>
  expect(run([line(tee), line(hose, 3)])).toEqual([]));
it("la cantidad sobrante cumple", () =>
  expect(run([line(tee), line(hose, 4)])).toEqual([]));
it("suma todos los renglones del material requerido", () => {
  expect(run([line(tee), line(hose, 1), line(hose, 1.75)])[0]).toMatchObject({
    presentQuantity: 2.75,
    missingQuantity: 0.25,
  });
});
it("dos reglas independientes no consumen el material de la otra", () => {
  const rules = [
    fixed,
    { ...fixed, id: "r2", trigger_material_id: elbow, value: 4 },
  ];
  expect(
    evaluateRules([line(tee), line(elbow), line(hose, 2)], rules, catalog).map(
      (v) => v.missingQuantity
    )
  ).toEqual([1, 2]);
  expect(
    evaluateRules([line(tee), line(elbow), line(hose, 4)], rules, catalog)
  ).toEqual([]);
});
it("ignora reglas inactivas", () =>
  expect(run([line(tee)], { ...fixed, is_active: false })).toEqual([]));
it("ignora un disparador eliminado", () =>
  expect(run([line(tee, 1, "removed")])).toEqual([]));
it("ignora la cantidad requerida eliminada", () =>
  expect(run([line(tee), line(hose, 3, "removed")])[0]?.presentQuantity).toBe(
    0
  ));
it("ignora renglones sin material aunque el disparador sea una categoría", () =>
  expect(run([line(null, 3, "unmatched")], category)).toEqual([]));
it("incluye líneas resueltas que aún necesitan revisión", () =>
  expect(run([line(tee, 1, "needs_review")])).toHaveLength(1));
it.each([null, 0, -1, NaN, Infinity])("omite cantidades inválidas %s", (q) =>
  expect(run([line(tee, q)])).toEqual([])
);
it("un requisito que falta no crea líneas ni dispara otras reglas", () => {
  const rules = [
    fixed,
    {
      ...fixed,
      id: "r2",
      trigger_material_id: hose,
      required_material_id: clip,
    },
  ];
  const lines = Object.freeze([Object.freeze(line(tee))]);
  expect(evaluateRules(lines, rules, catalog).map((v) => v.ruleId)).toEqual([
    fixed.id,
  ]);
  expect(evaluateRules([...lines, line(hose)], rules, catalog)).toHaveLength(2);
});
it("las dependencias circulares se evalúan una sola vez", () => {
  const back = {
    ...fixed,
    id: "back",
    required_material_id: tee,
    trigger_material_id: hose,
  };
  expect(
    evaluateRules([line(tee), line(hose)], [fixed, back], catalog)
  ).toHaveLength(2);
});
it("respeta el mensaje y la severidad de la regla", () => {
  expect(
    run([line(tee)], {
      ...fixed,
      severity: "error",
      message: "  Revisa la manguera  ",
    })[0]
  ).toMatchObject({ severity: "error", message: "Revisa la manguera" });
});
it("genera el mensaje cuando solo hay espacios", () =>
  expect(
    run([line(tee), line(hose, 2)], { ...fixed, message: " " })[0]?.message
  ).toContain("falta 1 m"));
it("redondea a tres decimales después de sumar", () => {
  expect(
    run([line(tee, 0.333), line(tee, 0.333)], { ...per, value: 0.5 })[0]
      ?.requiredQuantity
  ).toBe(0.333);
});
it("no introduce faltantes por 0,1 + 0,2", () =>
  expect(
    run([line(tee), line(hose, 0.1), line(hose, 0.2)], { ...fixed, value: 0.3 })
  ).toEqual([]));
it("tolera una diferencia de 0,0004", () =>
  expect(run([line(tee), line(hose, 2.9996)])).toEqual([]));
it("informa una diferencia superior a la tolerancia", () =>
  expect(run([line(tee), line(hose, 2.9994)])[0]?.missingQuantity).toBe(0.001));
it.each([0.001, 2.001])(
  "tolera exactamente media milésima al exigir la mitad de %s",
  (quantity) => {
    expect(
      run([line(tee, quantity), line(hose, Math.floor(quantity / 2))], {
        ...per,
        value: 0.5,
      })
    ).toEqual([]);
  }
);
it("una cantidad proporcional inferior a media milésima no genera avisos", () =>
  expect(run([line(tee, 0.001)], { ...per, value: 0.499 })).toEqual([]));
it("convierte la coma al validar y conserva la regla guardada", () => {
  expect(storedRule.parse({ ...fixed, value: "1,25" })).toMatchObject({
    value: 1.25,
    is_active: true,
  });
});
it.each(["", 0, -1, 1.1111, "NaN", "tres"])(
  "rechaza un valor inválido %s",
  (value) =>
    expect(ruleFields.safeParse({ ...fixed, value }).success).toBe(false)
);
it("rechaza el mismo material como requisito y disparador", () =>
  expect(
    ruleFields.safeParse({ ...fixed, required_material_id: tee }).success
  ).toBe(false));
it("rechaza dos disparadores", () =>
  expect(
    ruleFields.safeParse({ ...fixed, trigger_category: "Conexiones" }).success
  ).toBe(false));
it("rechaza una regla sin disparador", () =>
  expect(
    ruleFields.safeParse({ ...fixed, trigger_material_id: null }).success
  ).toBe(false));
it("descripción clara del ejemplo", () =>
  expect(describeRule({ ...fixed, value: 1 }, catalog)).toBe(
    'Si hay T de P a P, debe haber al menos 1 m de Manguera 1/2".'
  ));

it("la vista previa usa exactamente el faltante del motor y permite completarlo", () => {
  const input = ruleFields.parse({
    ...category,
    mode: "per_trigger_unit",
    value: "1,25",
  });
  const rows = [
    { id: tee, value: "1" },
    { id: elbow, value: "1" },
    { id: hose, value: "0,5" },
  ];
  const preview = previewRule(input, rows, catalog);
  const expected = evaluateRules(
    [line(tee), line(elbow), line(hose, 0.5)],
    [{ ...input, id: "preview", is_active: true }],
    catalog
  );
  expect(preview.violation).toEqual(expected[0]);
  expect(preview.violation?.missingQuantity).toBe(2);
  expect(
    previewRule(input, [...rows, { id: hose, value: "2" }], catalog)
  ).toEqual({ complete: true, applies: true, violation: undefined });
});
it("la vista previa distingue una regla no activada de una hoja incompleta", () => {
  const input = ruleFields.parse(fixed);
  expect(
    previewRule(input, [{ id: elbow, value: "1" }], catalog)
  ).toMatchObject({ complete: true, applies: false });
  expect(previewRule(input, [{ id: tee, value: "0" }], catalog).complete).toBe(
    false
  );
});
