import { z } from "zod";
import { stockInRowSchema } from "./validation";
import { MAX_ROWS } from "./workbook";
import { BATCH_SIZE } from "./catalog-import";

export const receiptSchema = z
  .string()
  .trim()
  .min(1, "Escribe la referencia de la entrega.")
  .max(200, "Usa máximo 200 caracteres.");
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const referenceSchema = z
  .object({
    text: receiptSchema,
    importId: z.uuid(),
    fileHash: hash,
    planHash: hash,
    batch: z.number().int().positive(),
    total: z.number().int().min(1).max(MAX_ROWS),
  })
  .refine((v) => v.batch <= v.total);
export type StockReference = z.infer<typeof referenceSchema>;

const entry = stockInRowSchema.pick({ code: true, quantity: true }).extend({
  materialId: z.uuid(),
  unit: z.string().trim().min(1),
  rowNumber: z.number().int().min(2).max(1048576),
});
export const stockBatchSchema = z
  .array(entry)
  .min(1)
  .max(BATCH_SIZE)
  .refine(
    (rows) => new Set(rows.map((r) => r.code)).size === rows.length,
    "Hay códigos repetidos."
  );
export type StockEntry = z.output<typeof entry>;

export const progressSchema = z.object({
  importId: z.uuid(),
  completed: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  appliedRows: z.number().int().nonnegative(),
  outcome: z.enum(["applied", "duplicate", "previous", "changed"]),
});
export type Progress = z.infer<typeof progressSchema>;

export function describeBatches(completed: number, total: number) {
  const range = (start: number, end: number) =>
    start === end ? String(end) : start + " a " + end;
  return (
    "Lotes aplicados: " +
    (completed ? range(1, completed) : "ninguno") +
    ". Pendientes: " +
    (completed === total ? "ninguno" : range(completed + 1, total)) +
    "."
  );
}
