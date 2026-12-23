"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  aliasSchema,
  materialSchema,
  removeAliasSchema,
  statusSchema,
} from "@/lib/domain/materials";
import { createClient } from "@/lib/supabase/server";

type Result =
  | { ok: true; data: { id: string } }
  | { ok: false; error: { code: string; message: string } };
function failure(message: string, code = "INVALID_INPUT"): Result {
  return { ok: false, error: { message, code } };
}
function done(id: string): Result {
  revalidatePath("/materials");
  revalidatePath("/materials/" + id);
  return { ok: true, data: { id } };
}
export async function saveMaterial(
  id: string | null,
  form: FormData
): Promise<Result> {
  const { orgId } = await requireUser();
  if (id !== null && !z.uuid().safeParse(id).success)
    return failure("El material no es válido.");
  const parsed = materialSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!parsed.success)
    return failure(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  const db = await createClient();
  const mutation =
    id === null
      ? db.from("materials").insert({ ...parsed.data, org_id: orgId })
      : db
          .from("materials")
          .update(parsed.data)
          .eq("id", id)
          .eq("org_id", orgId);
  const { data, error } = await mutation.select("id").single();
  if (error?.code === "23505")
    return failure(
      "Este código ya existe en tu empresa. Elige otro código.",
      "DUPLICATE_CODE"
    );
  if (error?.code === "23514")
    return failure("Revisa el nombre y las cantidades del material.");
  if (error)
    return failure(
      "No se pudo guardar el material. Inténtalo de nuevo.",
      "SAVE_FAILED"
    );
  return done(data.id);
}

export async function setMaterialActive(
  materialId: string,
  active: boolean
): Promise<Result> {
  const { orgId } = await requireUser();
  if (!statusSchema.safeParse({ materialId, active }).success)
    return failure("El material o el estado no son válidos.");
  const db = await createClient();
  const { error } = await db
    .from("materials")
    .update({ is_active: active })
    .eq("org_id", orgId)
    .eq("id", materialId)
    .select("id")
    .single();
  if (error)
    return failure(
      "No se pudo cambiar el estado del material.",
      "UPDATE_FAILED"
    );
  return done(materialId);
}
export async function addAlias(
  materialId: string,
  alias: string
): Promise<Result> {
  const { orgId } = await requireUser();
  const parsed = aliasSchema.safeParse({ materialId, alias });
  if (!parsed.success) return failure("Escribe un alias válido.");
  const db = await createClient();
  const { error } = await db.from("material_aliases").insert({
    org_id: orgId,
    material_id: materialId,
    alias: parsed.data.alias,
    source: "manual",
  });
  if (error?.code === "23505") {
    const { data } = await db
      .rpc("alias_owner", { p_alias: parsed.data.alias })
      .maybeSingle();
    const message = !data
      ? "Este alias ya existe en tu empresa."
      : data.material_id === materialId
        ? "Este material ya tiene ese alias."
        : "Este alias ya pertenece a " + data.code + " · " + data.name + ".";
    return failure(message, "DUPLICATE_ALIAS");
  }
  if (error?.code === "23514")
    return failure("Escribe un alias que incluya letras o números.");
  if (error)
    return failure(
      "No se pudo agregar el alias. Inténtalo de nuevo.",
      "SAVE_FAILED"
    );
  return done(materialId);
}
export async function removeAlias(
  materialId: string,
  aliasId: string
): Promise<Result> {
  const { orgId } = await requireUser();
  if (!removeAliasSchema.safeParse({ materialId, aliasId }).success)
    return failure("El alias no es válido.");
  const db = await createClient();
  const { error } = await db
    .from("material_aliases")
    .delete()
    .eq("id", aliasId)
    .eq("org_id", orgId)
    .eq("material_id", materialId)
    .select("id")
    .single();
  if (error)
    return failure(
      "No se pudo eliminar el alias. Actualiza la página e inténtalo de nuevo.",
      "DELETE_FAILED"
    );
  return done(materialId);
}
