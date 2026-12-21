import { z } from "zod";
import { catalogRowSchema, type CatalogRow } from "./validation";

export const BATCH_SIZE = 500;
export type ImportProblem = { rowNumber: number; message: string };
export type BatchSummary = {
  created: number;
  updated: number;
  skipped: number;
  aliasConflicts: number;
  errors: ImportProblem[];
};

// Reservar margen para la serialización de las acciones de Next.js.
const maxBytes = 700_000;
export function importBatches<T extends { rowNumber: number }>(
  rows: readonly T[]
) {
  const batches: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const row of rows) {
    const size = encoder.encode(JSON.stringify(row)).length + 1;
    if (size > maxBytes)
      throw new Error(
        "La fila " +
          row.rowNumber +
          " es demasiado grande. Reduce el contenido de sus celdas."
      );
    if (current.length === BATCH_SIZE || bytes + size > maxBytes) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += size;
  }
  if (current.length) batches.push(current);
  return batches;
}

export const catalogBatches = importBatches<CatalogRow>;
// La vista previa ya separó los alias y convirtió las cantidades. Validar
// la forma recibida antes de volver a aplicar el esquema de Excel.
const wireRow = z.object({
  rowNumber: z.number().int().min(2).max(1048576),
  code: z.string(),
  name: z.string(),
  unit: z.string(),
  category: z.string().nullish(),
  minStock: z.union([z.number(), z.string()]).nullish(),
  aliases: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .regex(/^[^;]+$/)
    )
    .default([]),
});

const codeSchema = z.object({ code: z.string().trim() });

export function revalidateCatalogBatch(rows: readonly unknown[]) {
  const errors: ImportProblem[] = [];
  const validRows: Omit<CatalogRow, "action">[] = [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const code = codeSchema.safeParse(row);
    if (code.success)
      counts.set(code.data.code, (counts.get(code.data.code) ?? 0) + 1);
  }
  rows.forEach((raw, index) => {
    const input = wireRow.safeParse(raw);
    if (!input.success) {
      const position = wireRow.shape.rowNumber.safeParse(
        raw && typeof raw === "object" && "rowNumber" in raw
          ? raw.rowNumber
          : null
      );
      errors.push({
        rowNumber: position.success ? position.data : index + 2,
        message:
          "La fila tiene un formato inválido. Revisa los datos y los alias.",
      });
      return;
    }
    const { rowNumber, aliases, ...values } = input.data;
    const row = catalogRowSchema.safeParse({
      ...values,
      aliases: aliases.join(";"),
    });
    if (!row.success) {
      errors.push({
        rowNumber,
        message: row.error.issues.map((issue) => issue.message).join(" "),
      });
    } else if ((counts.get(row.data.code) ?? 0) > 1) {
      errors.push({
        rowNumber,
        message: "El código " + row.data.code + " está repetido en el lote.",
      });
    } else validRows.push({ ...row.data, rowNumber });
  });
  return { validRows, errors };
}
