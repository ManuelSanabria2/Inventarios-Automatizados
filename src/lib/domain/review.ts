import { z } from "zod";
import { amountSchema } from "./transfers";
import type { SheetValidations, ValidationLine } from "./validations";

export const headerSchema = z.object({
  technician_id: z.uuid(),
  installation_id: z.uuid().nullable(),
  sheet_date: z.iso.date().nullable(),
});
export type ReviewHeader = z.infer<typeof headerSchema>;
export const draftSchema = headerSchema
  .extend({
    lines: z.array(
      z.object({
        id: z.uuid(),
        material_id: z.uuid().nullable(),
        amount: z.string(),
        unit: z.string().nullable(),
        removed: z.boolean(),
        reviewed: z.boolean(),
      })
    ),
  })
  .refine((d) => new Set(d.lines.map((l) => l.id)).size === d.lines.length);
export type Draft = z.infer<typeof draftSchema>;
export type EditLine = Draft["lines"][number];

export function parsedQuantity(value: string) {
  return amountSchema.safeParse(value).data ?? null;
}

export function draftLine(
  l: ValidationLine & { reviewed: boolean; draft_quantity: string | null }
): EditLine {
  return {
    id: l.id,
    material_id: l.material_id,
    unit: l.unit,
    amount:
      l.draft_quantity ??
      (l.quantity === null ? "" : String(l.quantity).replace(".", ",")),
    reviewed: l.reviewed,
    removed: l.status === "removed",
  };
}

export function validationLine(
  edit: EditLine,
  original: ValidationLine | undefined,
  lineNo: number,
  manual = false
): ValidationLine {
  const reassigned = manual || original?.material_id !== edit.material_id;
  return {
    id: edit.id,
    line_no: lineNo,
    material_id: edit.material_id,
    raw_text: original?.raw_text ?? "",
    quantity: parsedQuantity(edit.amount),
    unit: edit.unit,
    status: edit.removed ? "removed" : "ok",
    model_confidence: original?.model_confidence ?? null,
    legibility: original?.legibility ?? null,
    flags: reassigned ? [] : (original?.flags ?? []),
    match_score: reassigned ? null : (original?.match_score ?? null),
  };
}

export function canSubmit(
  lines: readonly ValidationLine[],
  active: ReadonlySet<string>
) {
  const included = lines.filter((l) => l.status !== "removed");
  return (
    included.length > 0 &&
    included.every(
      (l) =>
        l.material_id &&
        active.has(l.material_id) &&
        l.quantity !== null &&
        amountSchema.safeParse(l.quantity).success
    )
  );
}

// Compara las alertas vistas con las recalculadas. La autorización depende siempre del servidor.
export function reviewSignature(validation: SheetValidations) {
  return JSON.stringify([
    validation.lineFlags.map((f) => [f.lineId, f.severity, f.code, f.message]),
    validation.sheetAlerts.map((a) => [a.code, a.severity, a.details]),
  ]);
}
