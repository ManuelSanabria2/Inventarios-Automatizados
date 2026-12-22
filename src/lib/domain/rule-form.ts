import { z } from "zod";
import { formatQuantity, type Material } from "./materials";
import { amountSchema } from "./transfers";
import {
  evaluateRules,
  type MaterialRule,
  type RuleMaterial,
} from "./rules-engine";

export type CatalogMaterial = Pick<
  Material,
  "id" | "code" | "name" | "unit" | "category" | "is_active"
>;
export const sameCategory =
  "El material requerido pertenece a la categoría que activa la regla. Elige otra categoría o usa un material específico.";
export const amountError =
  "Escribe una cantidad mayor que cero con máximo tres decimales.";
export const ruleFields = z
  .object({
    name: z.string().trim().min(1, "Escribe un nombre para la regla."),
    trigger_material_id: z
      .uuid("Elige el material que activa la regla.")
      .nullable(),
    trigger_category: z
      .string()
      .trim()
      .min(1, "Elige una categoría.")
      .nullable(),
    required_material_id: z.uuid("Elige el material requerido."),
    mode: z.enum(["min_fixed", "per_trigger_unit"], {
      error: "Elige cómo calcular la cantidad.",
    }),
    value: amountSchema,
    severity: z.enum(["warning", "error"], {
      error: "Elige el tipo de aviso.",
    }),
    message: z
      .string()
      .trim()
      .nullish()
      .transform((value) => value || null),
  })
  .superRefine((rule, ctx) => {
    if (Boolean(rule.trigger_material_id) === Boolean(rule.trigger_category))
      ctx.addIssue({
        code: "custom",
        message: "Elige un material o una categoría para activar la regla.",
      });
    if (rule.trigger_material_id === rule.required_material_id)
      ctx.addIssue({
        code: "custom",
        message: "Una regla no puede exigir el mismo material que la activa.",
      });
  });

export const storedRule = ruleFields.safeExtend({
  id: z.uuid(),
  is_active: z.boolean(),
});
export type RuleInput = z.output<typeof ruleFields>;
export function ruleError(error: z.ZodError) {
  const issue = error.issues[0];
  return issue?.path[0] === "value"
    ? amountError
    : (issue?.message ?? "Revisa los datos de la regla.");
}
export function describeRule(
  rule: Pick<
    MaterialRule,
    | "trigger_material_id"
    | "trigger_category"
    | "required_material_id"
    | "mode"
    | "value"
  >,
  materials: ReadonlyMap<string, RuleMaterial>
) {
  const source = rule.trigger_material_id
    ? materials.get(rule.trigger_material_id)
    : null;
  const target = materials.get(rule.required_material_id);
  const subject =
    source?.name ?? "materiales de la categoría " + rule.trigger_category;
  const amount =
    formatQuantity(rule.value) +
    " " +
    (target?.unit ?? "und") +
    " de " +
    (target?.name ?? "material requerido");
  const per =
    rule.mode === "per_trigger_unit"
      ? " por cada " +
        (source?.unit ?? "unidad") +
        " de " +
        (source?.name ?? "esa categoría")
      : "";
  return `Si hay ${subject}, debe haber al menos ${amount}${per}.`;
}

export function previewRule(
  rule: RuleInput | null,
  rows: readonly { id: string; value: string }[],
  materials: ReadonlyMap<string, RuleMaterial>
) {
  const lines = rows.flatMap((row) => {
    const amount = amountSchema.safeParse(row.value);
    if (!materials.has(row.id) || !amount.success) return [];
    return [{ material_id: row.id, quantity: amount.data }];
  });
  if (!rule || rows.length !== lines.length)
    return { complete: false, applies: false, violation: undefined };
  const applies = lines.some((line) =>
    rule.trigger_material_id
      ? line.material_id === rule.trigger_material_id
      : materials.get(line.material_id)?.category === rule.trigger_category
  );
  const [violation] = evaluateRules(
    lines,
    [{ ...rule, id: "preview", is_active: true }],
    materials
  );
  return { complete: true, applies, violation };
}
