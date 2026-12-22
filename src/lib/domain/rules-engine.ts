import { formatQuantity } from "./materials";

export type RuleLine = {
  material_id: string | null;
  quantity: number | null;
  status?: string;
};
export type RuleMaterial = {
  name: string;
  unit: string;
  category: string | null;
};
export type MaterialRule = {
  id: string;
  name: string;
  is_active: boolean;
  trigger_material_id: string | null;
  trigger_category: string | null;
  required_material_id: string;
  mode: "min_fixed" | "per_trigger_unit";
  value: number;
  severity: "warning" | "error";
  message?: string | null;
};
export type RuleViolation = {
  code: "RULE_MISSING_DEPENDENCY";
  ruleId: string;
  ruleName: string;
  severity: MaterialRule["severity"];
  requiredMaterialId: string;
  requiredMaterialName: string;
  unit: string;
  requiredQuantity: number;
  presentQuantity: number;
  missingQuantity: number;
  message: string;
};

const scale = 1000;
const milli = (quantity: number) => Math.round(quantity * scale);

function add(totals: Map<string, number>, key: string, amount: number) {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

export function evaluateRules(
  lines: readonly RuleLine[],
  rules: readonly MaterialRule[],
  materialsById: ReadonlyMap<string, RuleMaterial>
): RuleViolation[] {
  // Las cantidades de la hoja están en milésimas. Sumar como enteros evita
  // propagar errores de coma flotante al reunir líneas repetidas.
  const materials = new Map<string, number>();
  const categories = new Map<string, number>();
  for (const { material_id: id, quantity, status } of lines) {
    if (
      !id ||
      status === "removed" ||
      quantity === null ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    )
      continue;
    const amount = milli(quantity);
    add(materials, id, amount);
    const category = materialsById.get(id)?.category;
    if (category) add(categories, category, amount);
  }

  const violations: RuleViolation[] = [];
  for (const rule of rules) {
    if (!rule.is_active) continue;
    const trigger = rule.trigger_material_id
      ? materials.get(rule.trigger_material_id)
      : categories.get(rule.trigger_category ?? "");
    if (!trigger) continue;

    // Comparar en millonésimas antes de redondear. Media milésima aún se tolera.
    const requiredExact =
      (rule.mode === "min_fixed" ? scale : trigger) * milli(rule.value);
    const present = materials.get(rule.required_material_id) ?? 0;
    if (requiredExact - present * scale <= scale / 2) continue;
    const required = Math.round(requiredExact / scale);
    const missingQuantity = (required - present) / scale;

    const item = materialsById.get(rule.required_material_id);
    const name = item?.name ?? "el material requerido";
    const unit = item?.unit ?? "";
    const amount = [formatQuantity(missingQuantity), unit]
      .filter(Boolean)
      .join(" ");
    violations.push({
      code: "RULE_MISSING_DEPENDENCY",
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      requiredMaterialId: rule.required_material_id,
      requiredMaterialName: name,
      unit,
      requiredQuantity: required / scale,
      presentQuantity: present / scale,
      missingQuantity,
      message:
        rule.message?.trim() ||
        `Falta ${name} (${missingQuantity === 1 ? "falta" : "faltan"} ${amount})`,
    });
  }
  return violations;
}
