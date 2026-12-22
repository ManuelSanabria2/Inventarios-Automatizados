import type { OrgSettings } from "../settings-schema";
import type { Tables } from "../types/database";
import { compareMeasures, lineMeasures } from "./matching";
import { formatQuantity } from "./materials";
import { normalizeText } from "./normalize";
import {
  evaluateRules,
  type MaterialRule,
  type RuleMaterial,
  type RuleViolation,
} from "./rules-engine";

type Severity = "error" | "warning";
type LineCode =
  | "UNMATCHED_ITEM"
  | "LOW_MATCH_SCORE"
  | "DIMENSION_MISMATCH"
  | "LOW_MODEL_CONFIDENCE"
  | "QUANTITY_INVALID"
  | "QUANTITY_NOT_INTEGER"
  | "QUANTITY_OUTLIER"
  | "UNIT_MISMATCH"
  | "DUPLICATE_LINE"
  | "EXCEEDS_TECHNICIAN_STOCK";
export type LineFlag = {
  lineId: string;
  code: LineCode;
  severity: Severity;
  message: string;
};
type Duplicate = {
  sheetId: string;
  reason: "hash" | "content";
  similarity: number | null;
};
type Difference = {
  field: "technician" | "installation";
  read: string;
  expected: string;
};
export type SheetAlert = { severity: Severity; message: string } & (
  | { code: "DUPLICATE_SHEET"; details: Duplicate[] }
  | { code: "HEADER_MISMATCH"; details: Difference[] }
  | { code: "RULE_MISSING_DEPENDENCY"; details: RuleViolation }
);

export type ValidationLine = Pick<
  Tables<"sheet_lines">,
  | "id"
  | "line_no"
  | "quantity"
  | "unit"
  | "material_id"
  | "match_score"
  | "model_confidence"
  | "legibility"
  | "status"
  | "raw_text"
> & { flags: readonly string[] };
export type ValidationMaterial = RuleMaterial & {
  code: string;
  max_reasonable_qty: number | null;
};
type Identity = Pick<Tables<"sheets">, "id" | "file_hash" | "sheet_date">;
export type SheetValidationInput = {
  sheet: Identity;
  header: {
    technician_name: string | null;
    installation_reference: string | null;
  } | null;
  technician: { id: string; full_name: string };
  installation: { id: string; code: string; name: string } | null;
  lines: readonly ValidationLine[];
  materialsById: ReadonlyMap<string, ValidationMaterial>;
  balances: ReadonlyMap<string, number>;
  history: ReadonlyMap<string, readonly number[]>;
  historicalLimits?: ReadonlyMap<string, number | null>;
  rules: readonly MaterialRule[];
  existingSheets: readonly (Identity & {
    technician_id: string;
    installation_id: string | null;
    material_ids: readonly string[];
  })[];
  settings: OrgSettings;
};

const countUnits = new Set(["und", "par", "caja", "rollo"]);
const positive = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value > 0;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const bySeverityAndCode = (
  a: LineFlag | SheetAlert,
  b: LineFlag | SheetAlert
) => compare(a.severity, b.severity) || compare(a.code, b.code);

export function historicalLimit(
  values: readonly number[],
  settings: OrgSettings
) {
  const sample = values.filter(positive);
  if (!sample.length || sample.length < settings.outlier_min_samples)
    return null;
  sample.sort((a, b) => a - b);
  // El rango es (n - 1) · 0,9. Separar décimas evita desplazar el límite.
  const rank = 9 * (sample.length - 1);
  const lower = Math.floor(rank / 10);
  const weight = rank % 10;
  const p90 =
    (sample[lower]! * (10 - weight) + sample[Math.ceil(rank / 10)]! * weight) /
    10;
  return p90 * settings.outlier_factor;
}

function headerDifferences({
  header,
  technician,
  installation,
}: SheetValidationInput) {
  const differences: Difference[] = [];
  if (!header) return differences;
  const read = normalizeText(header.technician_name ?? "");
  const full = normalizeText(technician.full_name).split(" ");
  if (read && header.technician_name) {
    // El primer nombre debe coincidir. Admitir apellidos omitidos, sin cambiar el orden.
    const [first, ...rest] = read.split(" ");
    let position = 0;
    const same =
      first === full[0] &&
      rest.every((word) => {
        position = full.indexOf(word, position + 1);
        return position !== -1;
      });
    if (!same)
      differences.push({
        field: "technician",
        read: header.technician_name,
        expected: technician.full_name,
      });
  }
  const reference = normalizeText(header.installation_reference ?? "");
  if (
    reference &&
    header.installation_reference &&
    installation &&
    reference !== normalizeText(installation.name) &&
    reference !== normalizeText(installation.code)
  ) {
    differences.push({
      field: "installation",
      read: header.installation_reference,
      expected: installation.code + " · " + installation.name,
    });
  }
  return differences;
}

function duplicates(
  { sheet, technician, installation, existingSheets }: SheetValidationInput,
  ids: Set<string>
) {
  const matches: Duplicate[] = [];
  for (const other of existingSheets) {
    if (other.id === sheet.id) continue;
    if (sheet.file_hash && other.file_hash === sheet.file_hash) {
      matches.push({ sheetId: other.id, reason: "hash", similarity: null });
      continue;
    }
    if (
      !ids.size ||
      !sheet.sheet_date ||
      sheet.sheet_date !== other.sheet_date ||
      technician.id !== other.technician_id ||
      (installation?.id ?? null) !== other.installation_id
    )
      continue;
    const materials = new Set(other.material_ids);
    let common = 0;
    for (const id of materials) if (ids.has(id)) common++;
    const similarity = common / (ids.size + materials.size - common);
    if (similarity >= 0.8)
      matches.push({ sheetId: other.id, reason: "content", similarity });
  }
  return matches.sort((a, b) => compare(a.sheetId, b.sheetId));
}

export function validateSheet(input: SheetValidationInput) {
  const { settings, materialsById, balances, history } = input;
  const lines = input.lines
    .filter((l) => l.status !== "removed")
    .sort((a, b) => a.line_no - b.line_no || compare(a.id, b.id));
  const totals = new Map<
    string,
    { count: number; milli: number; limit: number | null }
  >();
  for (const { material_id: id, quantity } of lines) {
    if (!id) continue;
    const group = totals.get(id) ?? {
      count: 0,
      milli: 0,
      limit: input.historicalLimits
        ? (input.historicalLimits.get(id) ?? null)
        : historicalLimit(history.get(id) ?? [], settings),
    };
    group.count++;
    // La columna quantity tiene tres decimales. Evitar que 0,1 + 0,2 supere 0,3.
    if (positive(quantity)) group.milli += Math.round(quantity * 1000);
    totals.set(id, group);
  }

  const lineFlags: LineFlag[] = [];
  for (const line of lines) {
    const flags: LineFlag[] = [];
    function flag(
      code: LineCode,
      message: string,
      severity: Severity = "warning"
    ) {
      flags.push({ lineId: line.id, code, message, severity });
    }
    const {
      material_id: id,
      match_score: score,
      model_confidence: confidence,
      quantity,
    } = line;
    const material = id ? materialsById.get(id) : undefined;
    if (!id)
      flag(
        "UNMATCHED_ITEM",
        "Elige el material que corresponde a esta línea.",
        "error"
      );
    if (
      score !== null &&
      score >= settings.match_review_threshold &&
      score < settings.match_auto_threshold
    )
      flag(
        "LOW_MATCH_SCORE",
        "Revisa el material sugerido. El parecido no alcanza para asignarlo automáticamente."
      );
    if (
      line.flags.includes("DIMENSION_MISMATCH") ||
      (material &&
        compareMeasures(
          lineMeasures(line.raw_text, (token) => token === material.code),
          material.name
        ) === "different")
    )
      flag(
        "DIMENSION_MISMATCH",
        "Las medidas de la hoja y del material no coinciden. Verifica el calibre."
      );
    if (
      (confidence !== null && confidence < settings.low_confidence_threshold) ||
      line.legibility === "partial" ||
      line.legibility === "illegible"
    )
      flag(
        "LOW_MODEL_CONFIDENCE",
        "La lectura es dudosa. Compara esta línea con el original."
      );
    if (!positive(quantity))
      flag(
        "QUANTITY_INVALID",
        "Escribe una cantidad numérica mayor que cero.",
        "error"
      );
    const group = id ? totals.get(id) : undefined;
    if (group && material) {
      const unit = normalizeText(material.unit);
      if (positive(quantity)) {
        if (countUnits.has(unit) && !Number.isInteger(quantity))
          flag(
            "QUANTITY_NOT_INTEGER",
            "Revisa la cantidad decimal en " + material.unit + "."
          );
        const maximum = material.max_reasonable_qty;
        const overMax = maximum !== null && quantity > maximum;
        // La interpolación de decimales puede dejar el límite ligeramente por debajo del valor exacto.
        const overHistory =
          group.limit !== null &&
          quantity - group.limit > 4 * Number.EPSILON * quantity;
        if (overMax || overHistory)
          flag(
            "QUANTITY_OUTLIER",
            overMax
              ? "La cantidad supera el máximo de " +
                  formatQuantity(maximum) +
                  " " +
                  material.unit +
                  " del catálogo."
              : "La cantidad supera lo habitual para este material según las hojas confirmadas."
          );
      }
      if (line.unit?.trim() && normalizeText(line.unit) !== unit)
        flag(
          "UNIT_MISMATCH",
          "La hoja indica " +
            line.unit +
            " y el catálogo usa " +
            material.unit +
            "."
        );
    }
    if (id && group) {
      if (group.count > 1)
        flag(
          "DUPLICATE_LINE",
          "Este material aparece en " +
            group.count +
            " líneas. Revisa el total."
        );
      const available = balances.get(id) ?? 0;
      const total = group.milli / 1000;
      if (total > 0 && total > available) {
        const suffix = material ? " " + material.unit : "";
        flag(
          "EXCEEDS_TECHNICIAN_STOCK",
          "La hoja suma " +
            formatQuantity(total) +
            suffix +
            " y el técnico tiene " +
            formatQuantity(available) +
            suffix +
            ".",
          "error"
        );
      }
    }
    lineFlags.push(...flags.sort(bySeverityAndCode));
  }

  const sheetAlerts: SheetAlert[] = [];
  const matches = duplicates(input, new Set(totals.keys()));
  if (matches.length)
    sheetAlerts.push({
      code: "DUPLICATE_SHEET",
      severity: "warning",
      details: matches,
      message: matches.some((m) => m.reason === "hash")
        ? "Ya se subió este archivo. Comprueba que no estés registrando el mismo consumo dos veces."
        : "Hay otra hoja con el mismo técnico, instalación, fecha y materiales similares.",
    });
  const differences = headerDifferences(input);
  if (differences.length)
    sheetAlerts.push({
      code: "HEADER_MISMATCH",
      severity: "warning",
      details: differences,
      message: differences
        .map(
          (d) =>
            (d.field === "technician" ? "Técnico" : "Instalación") +
            " en la hoja «" +
            d.read +
            "», selección «" +
            d.expected +
            "»."
        )
        .join(" "),
    });
  for (const violation of evaluateRules(lines, input.rules, materialsById)) {
    sheetAlerts.push({
      code: violation.code,
      severity: violation.severity,
      message: violation.message,
      details: violation,
    });
  }
  sheetAlerts.sort(
    (a, b) =>
      bySeverityAndCode(a, b) ||
      (a.code === "RULE_MISSING_DEPENDENCY" && b.code === a.code
        ? compare(a.details.ruleId, b.details.ruleId)
        : 0)
  );
  const summary = { errors: 0, warnings: 0 };
  for (const flag of [...lineFlags, ...sheetAlerts]) {
    if (flag.severity === "error") summary.errors++;
    else summary.warnings++;
  }
  return {
    lineFlags,
    sheetAlerts,
    summary,
    canConfirm: true as const,
    requiresAcknowledgement: summary.errors > 0,
  };
}
export type SheetValidations = ReturnType<typeof validateSheet>;
