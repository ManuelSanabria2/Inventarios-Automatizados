"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  technicianSchema,
  installationSchema,
  recordId,
  statusChangeSchema,
  type StatusChange,
} from "@/lib/domain/team";

type Result =
  | { ok: true; data: { id: string } }
  | { ok: false; error: { code: string; message: string } };
function fail(code: string, message: string): Result {
  return { ok: false, error: { code, message } };
}
function finish(
  path: string,
  {
    data,
    error,
  }: { data: { id: string } | null; error: { code: string } | null }
): Result {
  if (error?.code === "23505" && path === "/installations")
    return fail(
      "DUPLICATE_CODE",
      "Ya existe una instalación con ese código en tu empresa."
    );
  if (error || !data)
    return fail(
      "SAVE_FAILED",
      "No se pudo guardar el cambio. Actualiza la lista e inténtalo de nuevo."
    );
  revalidatePath(path);
  if (path === "/technicians") revalidatePath("/materials/[id]", "page");
  return { ok: true, data };
}

export async function saveTechnician(
  id: string | null,
  fields: FormData
): Promise<Result> {
  const { orgId } = await requireUser();
  const parsed = technicianSchema.safeParse(
    fields instanceof FormData ? Object.fromEntries(fields) : {}
  );
  if (!parsed.success)
    return fail(
      "INVALID_INPUT",
      parsed.error.issues[0]?.message ?? "Revisa los datos."
    );
  if (id !== null && !recordId.safeParse(id).success)
    return fail("INVALID_ID", "El técnico no es válido.");
  const db = await createClient();
  const table = db.from("technicians");
  const query =
    id === null
      ? table.insert({ ...parsed.data, org_id: orgId })
      : table.update(parsed.data).eq("org_id", orgId).eq("id", id);
  return finish("/technicians", await query.select("id").single());
}

export async function saveInstallation(
  id: string | null,
  fields: FormData
): Promise<Result> {
  const { orgId } = await requireUser();
  const parsed = installationSchema.safeParse(
    fields instanceof FormData ? Object.fromEntries(fields) : {}
  );
  if (!parsed.success)
    return fail(
      "INVALID_INPUT",
      parsed.error.issues[0]?.message ?? "Revisa los datos."
    );
  if (id !== null && !recordId.safeParse(id).success)
    return fail("INVALID_ID", "La instalación no es válida.");
  const db = await createClient();
  const table = db.from("installations");
  const query =
    id === null
      ? table.insert({ ...parsed.data, org_id: orgId })
      : table.update(parsed.data).eq("org_id", orgId).eq("id", id);
  return finish("/installations", await query.select("id").single());
}

export async function changeStatus(input: StatusChange): Promise<Result> {
  const { orgId } = await requireUser();
  const parsed = statusChangeSchema.safeParse(input);
  if (!parsed.success)
    return fail("INVALID_INPUT", "Revisa el estado seleccionado.");
  const item = parsed.data;
  const db = await createClient();
  if (item.kind === "installation") {
    return finish(
      "/installations",
      await db
        .from("installations")
        .update({ status: item.status })
        .eq("org_id", orgId)
        .eq("id", item.id)
        .select("id")
        .single()
    );
  }
  if (!item.active && !item.acknowledged) {
    const { data, error } = await db
      .from("technician_overview")
      .select("item_count")
      .eq("org_id", orgId)
      .eq("id", item.id)
      .single();
    if (error || !data)
      return fail(
        "LOOKUP_FAILED",
        "No se pudo consultar la bodega. Inténtalo de nuevo."
      );
    if (data.item_count)
      return fail(
        "STOCK_PENDING",
        "El saldo de la bodega cambió. El técnico debe devolver el material pendiente antes de desactivarlo. Puedes continuar de todas formas."
      );
  }
  return finish(
    "/technicians",
    await db
      .from("technicians")
      .update({ is_active: item.active })
      .eq("org_id", orgId)
      .eq("id", item.id)
      .select("id")
      .single()
  );
}
