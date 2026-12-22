"use server";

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
