"use server";

import { revalidatePath } from "next/cache";
import { canSubmit, reviewSignature } from "@/lib/domain/review";
import { normalizeText } from "@/lib/domain/normalize";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { storedRule } from "@/lib/domain/rule-form";
import { validateSheet } from "@/lib/domain/validations";
import { orgSettingsSchema } from "@/lib/settings-schema";
import { createClient } from "@/lib/supabase/server";

const identity = z.object({
  id: z.uuid(),
  file_hash: z.string().min(1),
  sheet_date: z.iso.date().nullable(),
  technician_id: z.uuid(),
  installation_id: z.uuid().nullable(),
});
const text = z.string().nullable();
const score = z.number().min(0).max(1).nullable();

const reviewSchema = z.object({
  sheet: identity.extend({
    org_id: z.uuid(),
    status: z.string(),
    review_version: z.int().nonnegative().default(0),
    original_filename: z.string(),
    storage_path: z.string(),
    mime_type: z.string(),
    notes: text,
    quality_notes: z.json(),
    validation_snapshot: z.json(),
    header_extracted: z
      .object({
        technician_name: text,
        installation_reference: text,
        date_text: text.optional(),
        notes: text.optional(),
      })
      .nullable(),
  }),
  technician: z.object({ id: z.uuid(), full_name: z.string() }),
  installation: z
    .object({ id: z.uuid(), code: z.string(), name: z.string() })
    .nullable(),
  lines: z.array(
    z.object({
      id: z.uuid(),
      org_id: z.uuid(),
      sheet_id: z.uuid(),
      line_no: z.int(),
      page: z.int(),
      raw_text: z.string(),
      raw_quantity_text: z.string(),
      raw_unit: text,
      quantity: z.number().nullable(),
      unit: text,
      model_confidence: score,
      legibility: text,
      material_id: z.uuid().nullable(),
      match_score: score,
      match_method: text,
      candidates: z.array(z.json()),
      flags: z.array(z.string()),
      status: z.string(),
      user_edited: z.boolean(),
      reviewed: z.boolean().default(false),
      draft_quantity: text.default(null),
      updated_at: z.string(),
    })
  ),
  settings: orgSettingsSchema,
  rules: z.array(storedRule),
  materials: z.array(
    z.object({
      id: z.uuid(),
      code: z.string(),
      name: z.string(),
      unit: z.string(),
      category: text,
      max_reasonable_qty: z.number().nullable(),
      is_active: z.boolean(),
      balance: z.number(),
      history: z.array(z.number()),
    })
  ),
  existingSheets: z.array(identity.extend({ material_ids: z.array(z.uuid()) })),
});

function fail(code: "INVALID_ID" | "NOT_FOUND" | "REVIEW_FAILED") {
  const message =
    code === "INVALID_ID"
      ? "El identificador de la hoja no es válido."
      : code === "NOT_FOUND"
        ? "No se encontró la hoja."
        : "No se pudo cargar la revisión. Vuelve a intentarlo.";
  return { ok: false as const, error: { code, message } };
}

export async function getSheetReview(sheetId: string) {
  const { orgId } = await requireUser();
  const id = z.uuid().safeParse(sheetId);
  if (!id.success) return fail("INVALID_ID");
  const db = await createClient();
  const { data, error } = await db.rpc("sheet_review_context", {
    p_id: id.data,
  });
  if (error) return fail("REVIEW_FAILED");
  if (data === null) return fail("NOT_FOUND");
  const parsed = reviewSchema.safeParse(data);
  if (!parsed.success) return fail("REVIEW_FAILED");
  const {
    sheet,
    lines,
    materials,
    technician,
    installation,
    settings,
    rules,
    existingSheets,
  } = parsed.data;
  if (sheet.org_id !== orgId || sheet.id !== id.data.toLowerCase())
    return fail("NOT_FOUND");
  if (
    technician.id !== sheet.technician_id ||
    (installation?.id ?? null) !== sheet.installation_id ||
    lines.some((line) => line.org_id !== orgId || line.sheet_id !== sheet.id)
  )
    return fail("REVIEW_FAILED");

  const materialsById = new Map(materials.map((m) => [m.id, m]));
  if (lines.some((l) => l.material_id && !materialsById.has(l.material_id)))
    return fail("REVIEW_FAILED");
  const validations = validateSheet({
    sheet,
    header: sheet.header_extracted,
    technician,
    installation,
    lines,
    materialsById,
    balances: new Map(materials.map((m) => [m.id, m.balance])),
    history: new Map(materials.map((m) => [m.id, m.history])),
    rules,
    existingSheets,
    settings,
  });
  // El histórico y los datos de otras hojas se quedan en el servidor.
  const items = materials.map(
    ({ id, code, name, unit, is_active, balance }) => ({
      id,
      code,
      name,
      unit,
      is_active,
      balance,
    })
  );
  return {
    ok: true as const,
    data: {
      sheet,
      technician,
      installation,
      lines,
      materials: items,
      settings,
      rules,
      validations,
    },
  };
}

const confirmationSchema = z.object({
  acknowledgedErrors: z.boolean(),
  forceNegative: z.boolean(),
  // Solo sirven para detectar una pestaña desactualizada.
  version: z.int().nonnegative().optional(),
  signature: z.string().optional(),
});
const messages = {
  INVALID_REQUEST: "Revisa los datos de la solicitud.",
  SHEET_ALREADY_CONFIRMED: "Esta hoja ya estaba confirmada.",
  SHEET_NOT_CONFIRMABLE:
    "Esta hoja ya no se puede confirmar. Consulta su estado.",
  REVIEW_CONFLICT:
    "La hoja o sus alertas cambiaron. Recarga para revisar los datos actuales.",
  INVALID_LINES: "Revisa los materiales y las cantidades.",
  INVALID_MATERIAL: "Hay un material inactivo. Actualiza la revisión.",
  ACKNOWLEDGEMENT_REQUIRED: "Reconoce los errores antes de confirmar.",
  INSUFFICIENT_TECHNICIAN_STOCK:
    "El saldo del técnico no alcanza. Revisa el faltante y autoriza el saldo negativo si corresponde.",
  CONFIRM_FAILED:
    "No pudimos comprobar el consumo. Recarga para consultar el estado de la hoja.",
  REASON_REQUIRED: "Escribe el motivo de la anulación.",
  SHEET_NOT_VOIDABLE:
    "Solo se pueden anular hojas confirmadas. Comprueba el estado de la hoja.",
  VOID_FAILED:
    "No pudimos comprobar la anulación. Recarga para consultar el estado de la hoja.",
};
function rejected(code: keyof typeof messages, conflict = false) {
  return { ok: false as const, code, error: messages[code], conflict };
}
function refreshSheet(id: string) {
  for (const path of [
    "/sheets",
    "/sheets/" + id,
    "/sheets/" + id + "/review",
    "/inventory",
    "/inventory/movements",
    "/technicians",
    "/materials",
  ])
    revalidatePath(path);
}
export async function confirmSheet(
  sheetId: string,
  options: z.input<typeof confirmationSchema>
) {
  await requireUser();
  const parsed = confirmationSchema.safeParse(options);
  if (!parsed.success || !z.uuid().safeParse(sheetId).success)
    return rejected("INVALID_REQUEST");
  const { acknowledgedErrors, forceNegative, version, signature } = parsed.data;
  const review = await getSheetReview(sheetId);
  if (!review.ok)
    return rejected(
      review.error.code === "REVIEW_FAILED"
        ? "CONFIRM_FAILED"
        : "SHEET_NOT_CONFIRMABLE",
      true
    );
  const { sheet, lines, materials, validations } = review.data;
  if (sheet.status === "confirmed") return rejected("SHEET_ALREADY_CONFIRMED");
  if (sheet.status !== "ready_for_review")
    return rejected("SHEET_NOT_CONFIRMABLE", true);
  if (
    (version !== undefined && version !== sheet.review_version) ||
    (signature !== undefined && signature !== reviewSignature(validations))
  )
    return rejected("REVIEW_CONFLICT", true);
  if (validations.requiresAcknowledgement && !acknowledgedErrors)
    return rejected("ACKNOWLEDGEMENT_REQUIRED");
  if (
    !canSubmit(
      lines,
      new Set(materials.filter((m) => m.is_active).map((m) => m.id))
    )
  )
    return rejected("INVALID_LINES");
  const exceeds = validations.lineFlags.some(
    (f) => f.code === "EXCEEDS_TECHNICIAN_STOCK"
  );
  if (exceeds && !forceNegative)
    return rejected("INSUFFICIENT_TECHNICIAN_STOCK");

  const totals = new Map<string, number>();
  const finalLines = lines
    .filter((l) => l.status !== "removed")
    .map((l) => {
      const first = l.candidates[0];
      const suggested =
        first && typeof first === "object" && !Array.isArray(first)
          ? first.materialId
          : null;
      const learned =
        l.user_edited &&
        l.match_method === "manual" &&
        l.material_id !== suggested
          ? normalizeText(l.raw_text)
          : "";
      // El libro agrupa las líneas. Aquí solo sumamos milésimas para comparar el faltante bajo bloqueo.
      const materialId = l.material_id!;
      totals.set(
        materialId,
        (totals.get(materialId) ?? 0) + Math.round(l.quantity! * 1000)
      );
      return {
        line_id: l.id,
        material_id: materialId,
        quantity: l.quantity,
        unit: l.unit,
        ...(learned ? { learned_text: learned } : {}),
      };
    });
  const shortages = materials.flatMap((m) => {
    const required = (totals.get(m.id) ?? 0) / 1000;
    return required > 0 && required > m.balance
      ? [{ material_id: m.id, required, available: m.balance }]
      : [];
  });
  if (exceeds !== Boolean(shortages.length))
    return rejected("REVIEW_CONFLICT", true);
  const db = await createClient();
  const { error } = await db.rpc("confirm_sheet", {
    p_sheet_id: sheet.id,
    p_lines: finalLines,
    p_force_negative: exceeds && forceNegative,
    p_validation_snapshot: {
      ...validations,
      acknowledgedErrors,
      forceNegative: exceeds && forceNegative,
      reviewVersion: sheet.review_version,
      header: {
        technician_id: sheet.technician_id,
        installation_id: sheet.installation_id,
        sheet_date: sheet.sheet_date,
      },
      shortages,
      alerts: [...validations.lineFlags, ...validations.sheetAlerts],
      lineNumbers: Object.fromEntries(lines.map((l) => [l.id, l.line_no])),
    },
  });
  if (error) {
    switch (error.message) {
      case "SHEET_ALREADY_CONFIRMED":
        return rejected("SHEET_ALREADY_CONFIRMED");
      case "REVIEW_CONFLICT":
      case "SHEET_NOT_CONFIRMABLE":
      case "INVALID_MATERIAL":
      case "INSUFFICIENT_TECHNICIAN_STOCK":
        return rejected(error.message, true);
      case "INVALID_LINES":
      case "ACKNOWLEDGEMENT_REQUIRED":
        return rejected(error.message);
      default:
        return rejected("CONFIRM_FAILED", true);
    }
  }
  refreshSheet(sheet.id);
  return { ok: true as const };
}

export async function voidSheet(sheetId: string, reason: string) {
  await requireUser();
  if (!z.uuid().safeParse(sheetId).success) return rejected("INVALID_REQUEST");
  const value = z.string().trim().min(1).safeParse(reason);
  if (!value.success) return rejected("REASON_REQUIRED");
  const db = await createClient();
  const { error } = await db.rpc("void_sheet", {
    p_sheet_id: sheetId,
    p_reason: value.data,
  });
  if (error)
    return rejected(
      error.message === "SHEET_NOT_VOIDABLE"
        ? "SHEET_NOT_VOIDABLE"
        : "VOID_FAILED"
    );
  refreshSheet(sheetId);
  return { ok: true as const };
}
