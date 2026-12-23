"use server";
import { checkImportLimit, importLimitError } from "@/lib/import-limit";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { BATCH_SIZE } from "@/lib/domain/excel/catalog-import";
import {
  progressSchema,
  referenceSchema,
  stockBatchSchema,
  type Progress,
} from "@/lib/domain/excel/stock-import";
import type { Database } from "@/lib/types/database";

type Material =
  Database["public"]["Functions"]["stock_import_materials"]["Returns"][number];
type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };
function fail(code: string, message: string) {
  return { ok: false as const, error: { code, message } };
}
export async function stockMaterials(
  codes: string[]
): Promise<Result<Material[]>> {
  await requireUser();
  const input = z
    .array(z.string().trim().min(1))
    .min(1)
    .max(BATCH_SIZE)
    .safeParse(codes);
  if (!input.success)
    return fail("INVALID_CODES", "Revisa los códigos del archivo.");
  const db = await createClient();
  const blocked = await checkImportLimit(db);
  if (blocked) return blocked;
  const { data, error } = await db.rpc("stock_import_materials", {
    p_codes: input.data,
  });
  if (error)
    return fail(
      "LOOKUP_FAILED",
      "No se pudo verificar el catálogo. Selecciona el archivo de nuevo."
    );
  return { ok: true, data };
}

// Una llamada por lote. La RPC comprueba los materiales bajo bloqueo y
// llama a post_stock_in junto con la actualización del avance.
export async function importStockIn(
  rows: unknown,
  reference: unknown
): Promise<Result<Progress>> {
  await requireUser();
  const ref = referenceSchema.safeParse(reference);
  if (!ref.success)
    return fail(
      "INVALID_REFERENCE",
      "Revisa la referencia y vuelve a seleccionar el archivo."
    );
  const batch = stockBatchSchema.safeParse(rows);
  if (!batch.success)
    return fail(
      "INVALID_BATCH",
      "Lote inválido. Revisa códigos, unidades y cantidades."
    );
  const { text, importId, fileHash, planHash, batch: number, total } = ref.data;
  const db = await createClient();
  const blocked = await checkImportLimit(db);
  if (blocked) return blocked;
  const { data, error } = await db.rpc("import_stock_batch", {
    p_import_id: importId,
    p_reference: text,
    p_file_hash: fileHash,
    p_plan_hash: planHash,
    p_batch: number,
    p_total: total,
    p_items: batch.data.map((row) => ({
      material_id: row.materialId,
      code: row.code,
      unit: row.unit,
      quantity: row.quantity,
    })),
  });
  if (error?.message === "RATE_LIMIT") return importLimitError;
  if (error?.message === "INVALID_MATERIAL")
    return fail(
      "INVALID_MATERIAL",
      "Un material cambió o está inactivo. Revisa el catálogo antes de reintentar."
    );
  const progress = progressSchema.safeParse(data);
  if (error || !progress.success)
    return fail(
      "UNCONFIRMED",
      "No se pudo confirmar el lote. Puedes reintentar con la misma referencia."
    );
  revalidatePath("/inventory");
  revalidatePath("/materials");
  revalidatePath("/materials/[id]", "page");
  return { ok: true, data: progress.data };
}

export async function stockProgress(
  reference: unknown
): Promise<Result<Progress | null>> {
  const { orgId } = await requireUser();
  const ref = referenceSchema.safeParse(reference);
  if (!ref.success)
    return fail("INVALID_REFERENCE", "La referencia no es válida.");
  const db = await createClient();
  const blocked = await checkImportLimit(db);
  if (blocked) return blocked;
  const { data, error } = await db
    .from("stock_imports")
    .select("import_id,completed_batches,total_batches,applied_rows,plan_hash")
    .eq("org_id", orgId)
    .eq("file_hash", ref.data.fileHash)
    .eq("reference", ref.data.text)
    .maybeSingle();
  if (error) return fail("UNCONFIRMED", "No se pudo consultar el avance.");
  if (!data) return { ok: true, data: null };
  return {
    ok: true,
    data: {
      importId: data.import_id,
      completed: data.completed_batches,
      total: data.total_batches,
      appliedRows: data.applied_rows,
      outcome:
        data.completed_batches === data.total_batches
          ? data.import_id === ref.data.importId
            ? "applied"
            : "duplicate"
          : data.plan_hash === ref.data.planHash &&
              data.total_batches === ref.data.total
            ? "previous"
            : "changed",
    },
  };
}
