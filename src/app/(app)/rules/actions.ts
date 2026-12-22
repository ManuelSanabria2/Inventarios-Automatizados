"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  ruleFields,
  ruleError,
  sameCategory,
  type RuleInput,
} from "@/lib/domain/rule-form";

type Result =
  | { ok: true; data: { id: string } }
  | { ok: false; error: { code: string; message: string } };
function fail(code: string, message: string): Result {
  return { ok: false, error: { code, message } };
}
function finish({
  data,
  error,
}: {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
}): Result {
  if (error?.code === "23505")
    return fail(
      "DUPLICATE_RULE",
      "Ya existe una regla con esos materiales, cálculo y cantidad. Edita la regla existente o vuelve a activarla."
    );
  if (error?.message === "SELF_TRIGGER_CATEGORY")
    return fail(error.message, sameCategory);
  if (error?.message === "INVALID_RULE_CATEGORY")
    return fail(error.message, "Elige una categoría con materiales activos.");
  if (error?.message === "INVALID_RULE_MATERIAL" || error?.code === "23503")
    return fail(
      "INVALID_RULE_MATERIAL",
      "Elige materiales activos del catálogo de tu empresa."
    );
  if (error || !data)
    return fail(
      "RULE_WRITE_FAILED",
      "No se pudo guardar este cambio. Actualiza la lista y vuelve a intentarlo."
    );
  revalidatePath("/rules");
  return { ok: true, data };
}

export async function saveRule(
  id: string | null,
  fields: RuleInput
): Promise<Result> {
  const { orgId } = await requireUser();
  if (!z.uuid().nullable().safeParse(id).success)
    return fail("INVALID_ID", "No se encontró la regla.");
  const parsed = ruleFields.safeParse(fields);
  if (!parsed.success) return fail("INVALID_RULE", ruleError(parsed.error));
  const db = await createClient();
  const change = id
    ? db
        .from("material_rules")
        .update(parsed.data)
        .eq("org_id", orgId)
        .eq("id", id)
    : db.from("material_rules").insert({ ...parsed.data, org_id: orgId });
  return finish(await change.select("id").single());
}

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete"), id: z.uuid() }),
  z.object({ action: z.literal("toggle"), id: z.uuid(), active: z.boolean() }),
]);
export async function changeRule(
  input: z.infer<typeof changeSchema>
): Promise<Result> {
  const { orgId } = await requireUser();
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success)
    return fail("INVALID_ACTION", "No se pudo identificar la regla.");
  const db = await createClient();
  const rule = parsed.data;
  const change =
    rule.action === "delete"
      ? db.from("material_rules").delete()
      : db.from("material_rules").update({ is_active: rule.active });
  return finish(
    await change.eq("org_id", orgId).eq("id", rule.id).select("id").single()
  );
}
