"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { downloadOriginal } from "@/lib/download-original";
import { requireUser } from "@/lib/auth/session";
import { getPublicEnv } from "@/lib/env.public";
import { createClient } from "@/lib/supabase/server";
import {
  bucket,
  hashSchema,
  registrationSchema,
  sheetPath,
} from "@/lib/domain/sheet-files";

type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { message: string; retryable: boolean } };
const receipt = z.object({ id: z.uuid(), duplicate: z.boolean() });
function fail(message: string, retryable = false) {
  return { ok: false as const, error: { message, retryable } };
}
export async function checkDuplicate(
  hash: string,
  id: string
): Promise<Result<string | null>> {
  const { orgId } = await requireUser();
  if (!hashSchema.safeParse(hash).success || !z.uuid().safeParse(id).success)
    return fail("No se pudo identificar el archivo.");
  const db = await createClient();
  const { data, error } = await db
    .from("sheets")
    .select("id")
    .eq("org_id", orgId)
    .eq("file_hash", hash)
    .neq("id", id)
    .order("created_at")
    .limit(1);
  if (error) return fail("No se pudo verificar si esta hoja ya existe.", true);
  return { ok: true, data: data[0]?.id ?? null };
}

export async function registerSheet(
  input: unknown
): Promise<Result<z.infer<typeof receipt>>> {
  const { orgId } = await requireUser();
  const parsed = registrationSchema(getPublicEnv().MAX_UPLOAD_MB).safeParse(
    input
  );
  if (!parsed.success)
    return fail("Revisa el técnico, la fecha y el tipo o tamaño del archivo.");
  const file = parsed.data;
  return persist(orgId, file);
}
const replacement = () =>
  registrationSchema(getPublicEnv().MAX_UPLOAD_MB)
    .omit({ technicianId: true, installationId: true, date: true })
    .extend({ previous: z.uuid(), version: z.int().nonnegative() });
export async function registerReplacement(input: unknown) {
  const { orgId } = await requireUser();
  const parsed = replacement().safeParse(input);
  if (!parsed.success) return fail("Revisa el archivo y vuelve a intentarlo.");
  return persist(orgId, parsed.data);
}
async function persist(
  orgId: string,
  file:
    | z.infer<ReturnType<typeof registrationSchema>>
    | z.infer<ReturnType<typeof replacement>>
): Promise<Result<z.infer<typeof receipt>>> {
  const path = sheetPath(orgId, file.id, file.mime);
  const db = await createClient();
  const { data: object, error: infoError } = await db.storage
    .from(bucket)
    .info(path);
  if (infoError || !object)
    return fail(
      "No se encontró el archivo en Storage. Reintenta la subida.",
      true
    );
  const size = Number(object.size ?? object.metadata?.size);
  const mime = object.contentType ?? object.metadata?.mimetype;
  if (size !== file.size || mime !== file.mime)
    return fail(
      "El tamaño o tipo almacenado no coincide con el archivo preparado."
    );
  try {
    await downloadOriginal(
      db,
      orgId,
      file.id,
      {
        mime_type: file.mime,
        storage_path: path,
        file_size: size,
        file_hash: file.hash,
      },
      getPublicEnv().MAX_UPLOAD_MB
    );
  } catch {
    return fail(
      "No se pudo verificar el contenido del archivo. Revisa el original y vuelve a intentarlo.",
      true
    );
  }
  const args = {
    p_id: file.id,
    p_filename: file.filename,
    p_mime: file.mime,
    p_size: size,
    p_hash: file.hash,
    p_allow_duplicate: file.allowDuplicate,
  };
  const { data, error } =
    "previous" in file
      ? await db.rpc("replace_uploaded_sheet", {
          ...args,
          p_previous: file.previous,
          p_version: file.version,
        })
      : await db.rpc("register_uploaded_sheet", {
          ...args,
          p_technician: file.technicianId,
          ...(file.installationId
            ? { p_installation: file.installationId }
            : {}),
          ...(file.date ? { p_date: file.date } : {}),
        });
  if (error) {
    if (error.message === "REPLACEMENT_CONFLICT")
      return fail(
        "La hoja cambió. Actualiza la página antes de volver a subirla."
      );
    if (error.message === "INVALID_TECHNICIAN")
      return fail("Ese técnico ya no está disponible.");
    if (error.message === "INVALID_INSTALLATION")
      return fail("La instalación ya no está abierta.");
    if (error.message === "SHEET_ID_CONFLICT")
      return fail(
        "Ya hay una hoja con esta clave y otros datos. Consulta tus hojas."
      );
    return fail(
      "No se pudo registrar la hoja. Reintenta sin seleccionar el archivo de nuevo.",
      true
    );
  }
  const result = receipt.safeParse(data);
  if (!result.success)
    return fail("No se pudo verificar la creación de la hoja.", true);
  if (!result.data.duplicate) revalidatePath("/sheets");
  return { ok: true, data: result.data };
}
