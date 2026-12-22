"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getOrgSettings } from "@/lib/org-settings";
import { historicalLimit } from "@/lib/domain/validations";
import {
  canSubmit,
  draftSchema,
  headerSchema,
  parsedQuantity,
  reviewSignature,
} from "@/lib/domain/review";
import { bucket, sheetPath, storedType } from "@/lib/domain/sheet-files";
import { getSheetReview } from "../actions";

const inputs = z.object({
  catalog: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      unit: z.string(),
      code: z.string(),
      category: z.string().nullable(),
      max_reasonable_qty: z.number().nullable(),
      is_active: z.boolean(),
      history: z.array(z.number()),
    })
  ),
  balances: z.record(z.uuid(), z.number()),
  existingSheets: z.array(
    headerSchema.extend({
      id: z.uuid(),
      file_hash: z.string(),
      material_ids: z.array(z.uuid()),
    })
  ),
});
const base = z.object({ id: z.uuid(), version: z.int().nonnegative() });
const changed =
  "La hoja o sus alertas cambiaron. Recarga para revisar los datos actuales.";
const fail = (error: string, conflict = false, uncertain = false) => ({
  ok: false as const,
  error,
  conflict,
  uncertain,
});

export async function reviewInputs(input: unknown) {
  await requireUser();
  const parsed = z
    .object({ id: z.uuid(), header: headerSchema, catalog: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return fail("Revisa el encabezado.");
  const { id, header, catalog } = parsed.data;
  const db = await createClient();
  const [response, settings] = await Promise.all([
    db.rpc("review_inputs", { p_id: id, p_header: header, p_catalog: catalog }),
    catalog ? getOrgSettings() : null,
  ]);
  const result = inputs.safeParse(response.data);
  if (response.error || !result.success)
    return fail("No se pudieron consultar los saldos y las coincidencias.");
  const { balances, existingSheets } = result.data;
  const materials = result.data.catalog.map(({ history, ...m }) => ({
    ...m,
    limit: settings ? historicalLimit(history, settings) : null,
  }));
  return { ok: true as const, materials, balances, existingSheets };
}

export async function originalUrl(id: string) {
  const { orgId } = await requireUser();
  if (!z.uuid().safeParse(id).success) return null;
  const db = await createClient();
  const { data } = await db
    .from("sheets")
    .select("storage_path,mime_type")
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  const mime = storedType.safeParse(data?.mime_type);
  if (
    !data ||
    !mime.success ||
    data.storage_path !== sheetPath(orgId, id, mime.data)
  )
    return null;
  const result = await db.storage
    .from(bucket)
    .createSignedUrl(data.storage_path, 300);
  return result.data?.signedUrl ?? null;
}

export async function saveReview(input: unknown) {
  await requireUser();
  const parsed = base
    .extend({ request: z.uuid() })
    .and(
      z.discriminatedUnion("mode", [
        z.object({ mode: z.literal("save"), draft: draftSchema }),
        z.object({ mode: z.literal("discard") }),
      ])
    )
    .safeParse(input);
  if (!parsed.success) return fail("Revisa los datos del borrador.");
  const { id, version, request } = parsed.data;
  const draft = parsed.data.mode === "save" ? parsed.data.draft : null;
  const db = await createClient();
  const { error, data } = await db.rpc("save_sheet_review", {
    p_id: id,
    p_version: version,
    p_request: request,
    p_discard: draft === null,
    p_draft: draft
      ? {
          ...draft,
          lines: draft.lines.map((l) => ({
            ...l,
            quantity: parsedQuantity(l.amount),
          })),
        }
      : {},
  });
  if (error) {
    if (["REVIEW_CONFLICT", "SHEET_NOT_EDITABLE"].includes(error.message))
      return fail(changed, true);
    if (error.message === "INVALID_HEADER")
      return fail("Revisa el técnico y la instalación.");
    if (error.message === "INVALID_MATERIAL")
      return fail("Hay un material inactivo. Elige otro.");
    return fail("No se pudo guardar. Comprueba tu conexión.", false, true);
  }
  if (!draft) revalidatePath("/sheets");
  return { ok: true as const, version: data };
}

export async function confirmReview(input: unknown) {
  await requireUser();
  const parsed = base
    .extend({ acknowledged: z.boolean(), signature: z.string() })
    .safeParse(input);
  if (!parsed.success) return fail("Revisa la solicitud de confirmación.");
  const { id, version, acknowledged, signature } = parsed.data;
  const result = await getSheetReview(id);
  if (!result.ok) return fail(result.error.message);
  const { sheet, lines, materials, validations } = result.data;
  if (
    sheet.status !== "ready_for_review" ||
    version !== sheet.review_version ||
    signature !== reviewSignature(validations)
  )
    return fail(changed, true);
  if (
    !canSubmit(
      lines,
      new Set(materials.filter((m) => m.is_active).map((m) => m.id))
    )
  )
    return fail("Revisa los materiales y las cantidades.");
  if (validations.requiresAcknowledgement && !acknowledged)
    return fail("Reconoce los errores antes de confirmar.");
  const totals = new Map<string, number>();
  for (const l of lines)
    if (l.status !== "removed" && l.material_id && l.quantity !== null)
      totals.set(
        l.material_id,
        (totals.get(l.material_id) ?? 0) + Math.round(l.quantity * 1000)
      );
  const shortages = materials.flatMap((m) => {
    const required = (totals.get(m.id) ?? 0) / 1000;
    return required > 0 && required > m.balance
      ? [{ material_id: m.id, required, available: m.balance }]
      : [];
  });
  if (shortages.length && !acknowledged) return fail(changed, true);
  const db = await createClient();
  const { error } = await db.rpc("confirm_sheet_review", {
    p_id: id,
    p_version: version,
    p_shortages: shortages,
    p_snapshot: {
      ...validations,
      acknowledged,
      alerts: [...validations.lineFlags, ...validations.sheetAlerts],
    },
  });
  if (error)
    return [
      "REVIEW_CONFLICT",
      "INSUFFICIENT_TECHNICIAN_STOCK",
      "INVALID_MATERIAL",
    ].includes(error.message)
      ? fail(changed, true)
      : fail(
          "No se pudo confirmar el consumo. Comprueba el estado de la hoja antes de reintentar."
        );
  revalidatePath("/sheets");
  revalidatePath("/inventory");
  revalidatePath("/technicians");
  return { ok: true as const };
}
