import { z } from "zod";
import {
  labels,
  type Column,
  type ColumnMapping,
  type ImportKind,
} from "./columns";
import { excelRowNumber, type WorkbookRow } from "./workbook";

function asText(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

const required = (message: string) =>
  z.preprocess(asText, z.string().min(1, message));
const optional = z.preprocess(
  asText,
  z.string().transform((value) => value || null)
);

// Redondeo decimal como numeric(14,3). La multiplicación binaria por 1000
// pierde empates como 0,5005. Sin agrupación, el resultado se convierte a Number.
const precision = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 3,
});

function decimal(value: unknown) {
  if (value == null || (typeof value === "string" && !value.trim()))
    return null;
  if (typeof value === "string") {
    const text = value.trim().replace(",", ".");
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return NaN;
    value = Number(text);
  }
  if (typeof value !== "number" || !Number.isFinite(value)) return NaN;
  return value < 0 ? value : Number(precision.format(value));
}
const amount = z
  .number({ error: "Escribe una cantidad numérica." })
  .lt(1e11, "La cantidad supera el máximo permitido.");
const code = required("El código es obligatorio.");
export const catalogRowSchema = z.object({
  code,
  name: required("El nombre es obligatorio.").refine(
    (v) => !v || /[\p{L}\p{N}./"]/u.test(v),
    "El nombre debe incluir texto o una medida."
  ),
  unit: required("La unidad es obligatoria."),
  category: optional,
  minStock: z.preprocess(
    decimal,
    amount.nonnegative("El stock mínimo no puede ser negativo.").nullable()
  ),
  aliases: z.preprocess(
    asText,
    z
      .string()
      .transform((text) =>
        text
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean)
      )
      .refine(
        (values) => values.every((value) => /[\p{L}\p{N}./"]/u.test(value)),
        "Revisa los alias que solo contienen símbolos."
      )
  ),
});
export const stockInRowSchema = z.object({
  code,
  quantity: z.preprocess(
    decimal,
    amount.positive("La cantidad debe ser mayor que cero.")
  ),
  note: optional,
});

export type CatalogRow = z.output<typeof catalogRowSchema> & {
  rowNumber: number;
  action: "create" | "update";
};
export type StockInRow = z.output<typeof stockInRowSchema> & {
  rowNumber: number;
};
export type ValidationContext = {
  /** Código exacto → activo. Un Set representa códigos activos salvo los indicados en inactiveCodes. */
  existingCodes: ReadonlyMap<string, boolean> | ReadonlySet<string>;
  inactiveCodes?: ReadonlySet<string>;
};
export type RowError = {
  rowNumber: number;
  column: string;
  code:
    | "REQUIRED"
    | "INVALID_QUANTITY"
    | "INVALID_MIN_STOCK"
    | "DUPLICATE_CODE"
    | "UNKNOWN_CODE"
    | "INACTIVE_CODE";
  message: string;
};
export type ValidationResult<Row> = { validRows: Row[]; errors: RowError[] };

function mappedCell(row: WorkbookRow, mapping: ColumnMapping, field: Column) {
  const header = mapping[field];
  return header !== undefined && Object.hasOwn(row, header)
    ? row[header]
    : null;
}

export function validateRows(
  rows: readonly WorkbookRow[],
  mapping: ColumnMapping,
  kind: "catalog",
  context: ValidationContext
): ValidationResult<CatalogRow>;
export function validateRows(
  rows: readonly WorkbookRow[],
  mapping: ColumnMapping,
  kind: "stock_in",
  context: ValidationContext
): ValidationResult<StockInRow>;
export function validateRows(
  rows: readonly WorkbookRow[],
  mapping: ColumnMapping,
  kind: ImportKind,
  context: ValidationContext
): ValidationResult<CatalogRow | StockInRow>;
export function validateRows(
  rows: readonly WorkbookRow[],
  mapping: ColumnMapping,
  kind: ImportKind,
  context: ValidationContext
): ValidationResult<CatalogRow | StockInRow> {
  const validRows: (CatalogRow | StockInRow)[] = [];
  const errors: RowError[] = [];
  const counts = new Map<string, number>();
  const entries = rows
    .map((row, index) => ({ row, rowNumber: row[excelRowNumber] ?? index + 2 }))
    .filter(({ row }) =>
      Object.values(row).some((v) => v != null && String(v).trim() !== "")
    );
  for (const { row } of entries) {
    const key = asText(mappedCell(row, mapping, "code"));
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const { existingCodes, inactiveCodes } = context;
  for (const { row, rowNumber } of entries) {
    const start = errors.length;
    const cell = (field: Column) => mappedCell(row, mapping, field);
    function report(field: Column, code: RowError["code"], message: string) {
      errors.push({
        rowNumber,
        column: mapping[field] ?? labels[field],
        code,
        message,
      });
    }
    const key = asText(cell("code"));
    const inactive =
      inactiveCodes?.has(key) ||
      ("get" in existingCodes && existingCodes.get(key) === false);
    const exists = existingCodes.has(key) || inactive;
    if (key && (counts.get(key) ?? 0) > 1)
      report(
        "code",
        "DUPLICATE_CODE",
        "El código " + key + " está repetido en el archivo."
      );
    if (kind === "stock_in" && key) {
      if (!exists)
        report(
          "code",
          "UNKNOWN_CODE",
          "El código " + key + " no existe en el catálogo."
        );
      else if (inactive)
        report(
          "code",
          "INACTIVE_CODE",
          "El material " + key + " está inactivo."
        );
    }

    const parsed =
      kind === "catalog"
        ? catalogRowSchema.safeParse({
            code: key,
            name: cell("name"),
            unit: cell("unit"),
            category: cell("category"),
            minStock: cell("minStock"),
            aliases: cell("aliases"),
          })
        : stockInRowSchema.safeParse({
            code: key,
            quantity: cell("quantity"),
            note: cell("note"),
          });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Column;
        if (field === "quantity" && decimal(cell(field)) === null)
          report(field, "REQUIRED", "La cantidad es obligatoria.");
        else
          report(
            field,
            field === "quantity"
              ? "INVALID_QUANTITY"
              : field === "minStock"
                ? "INVALID_MIN_STOCK"
                : "REQUIRED",
            issue.message
          );
      }
      continue;
    }
    if (errors.length !== start) continue;
    if ("name" in parsed.data)
      validRows.push({
        ...parsed.data,
        rowNumber,
        action: exists ? "update" : "create",
      });
    else validRows.push({ ...parsed.data, rowNumber });
  }
  return { validRows, errors };
}
