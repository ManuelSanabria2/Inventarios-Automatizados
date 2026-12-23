"use server";
import { checkImportLimit, importLimitError } from "@/lib/import-limit";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  BATCH_SIZE,
  revalidateCatalogBatch,
  type BatchSummary,
} from "@/lib/domain/excel/catalog-import";

type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };
function failure(code: string, message: string) {
  return { ok: false as const, error: { code, message } };
}

export async function checkCatalogCodes(
  codes: string[]
): Promise<Result<string[]>> {
  await requireUser();
  const input = z
    .array(z.string().trim().min(1))
    .min(1)
    .max(BATCH_SIZE)
    .safeParse(codes);
  if (!input.success)
    return failure("INVALID_CODES", "Revisa los códigos del archivo.");
  const db = await createClient();
  const blocked = await checkImportLimit(db);
  if (blocked) return blocked;
  const { data, error } = await db.rpc("catalog_existing_codes", {
    p_codes: input.data,
  });
  if (error)
    return failure(
      "LOOKUP_FAILED",
      "No se pudieron consultar los códigos. Vuelve a seleccionar el archivo."
    );
  return { ok: true, data };
}

const counts = z.object({
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  rejected: z.array(z.number().int()),
  aliasConflicts: z.number().int().nonnegative(),
});
export async function importCatalog(
  rows: unknown
): Promise<Result<BatchSummary>> {
  await requireUser();
  if (!Array.isArray(rows) || !rows.length || rows.length > BATCH_SIZE)
    return failure(
      "INVALID_BATCH",
      "Cada lote debe contener entre 1 y 500 filas."
    );
  const { validRows, errors } = revalidateCatalogBatch(rows);
  if (!validRows.length)
    return {
      ok: true,
      data: {
        created: 0,
        updated: 0,
        skipped: rows.length,
        aliasConflicts: 0,
        errors,
      },
    };
  const db = await createClient();
  const blocked = await checkImportLimit(db);
  if (blocked) return blocked;
  const { data, error } = await db.rpc("import_catalog", { p_rows: validRows });
  if (error?.message === "RATE_LIMIT") return importLimitError;
  if (error)
    return failure(
      "IMPORT_FAILED",
      "No se pudo guardar el lote. Revisa la conexión y vuelve a intentarlo."
    );
  const result = counts.safeParse(data);
  if (
    !result.success ||
    result.data.created + result.data.updated + result.data.rejected.length !==
      validRows.length
  )
    return failure(
      "INVALID_RESULT",
      "No se pudo verificar el resultado del lote. Revisa el catálogo antes de continuar."
    );
  const { created, updated, aliasConflicts, rejected } = result.data;
  for (const rowNumber of rejected)
    errors.push({
      rowNumber,
      message:
        "Revisa el nombre, la unidad, el mínimo y los alias. El catálogo no aceptó esta fila.",
    });
  revalidatePath("/materials");
  revalidatePath("/materials/[id]", "page");
  return {
    ok: true,
    data: { created, updated, skipped: errors.length, aliasConflicts, errors },
  };
}
