"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getOrgSettings } from "@/lib/org-settings";
import { historicalLimit } from "@/lib/domain/validations";
import { draftSchema, headerSchema, parsedQuantity } from "@/lib/domain/review";
import {
  signedUrlSeconds,
  bucket,
  sheetPath,
  storedType,
} from "@/lib/domain/sheet-files";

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
    .createSignedUrl(data.storage_path, signedUrlSeconds);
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
