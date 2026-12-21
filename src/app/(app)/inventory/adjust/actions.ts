"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  adjustmentSchema,
  confirmationSchema,
  previewSchema,
  type Preview,
} from "@/lib/domain/inventory";

type Result =
  | { ok: true; data: Preview }
  | { ok: false; error: { code: string; message: string } };
function fail(code: string, message: string): Result {
  return { ok: false, error: { code, message } };
}

async function runAdjustment(
  input: unknown,
  confirm: boolean
): Promise<Result> {
  await requireUser();
  const parsed = (confirm ? confirmationSchema : adjustmentSchema).safeParse(
    input
  );
  if (!parsed.success)
    return fail(
      "INVALID_INPUT",
      "Selecciona una bodega y un material, usa una cantidad positiva y escribe un motivo de al menos 5 caracteres."
    );
  const values = parsed.data;
  const args = {
    p_warehouse_id: values.warehouseId,
    p_material_id: values.materialId,
    p_delta: values.direction === "add" ? values.quantity : -values.quantity,
  };
  const db = await createClient();
  const { data, error } =
    confirm && "expected" in values && typeof values.expected === "number"
      ? await db.rpc("adjust_stock", {
          ...args,
          p_reason: values.reason,
          p_expected_balance: values.expected,
        })
      : await db.rpc("adjustment_preview", args);
  if (error) {
    if (error.message === "BALANCE_CHANGED")
      return fail(
        "BALANCE_CHANGED",
        "El saldo cambió desde la revisión. Vuelve a revisar el ajuste antes de confirmar."
      );
    if (error.message.startsWith("INSUFFICIENT_STOCK"))
      return fail(
        "INSUFFICIENT_STOCK",
        "El ajuste dejaría un saldo negativo. Revisa la cantidad."
      );
    if (
      error.message === "INVALID_MATERIAL" ||
      error.message === "INVALID_WAREHOUSE"
    )
      return fail(
        error.message,
        "Revisa la bodega y el material. El material debe estar activo."
      );
    return fail(
      "UNCONFIRMED",
      confirm
        ? "No se pudo comprobar el ajuste. Consulta el historial antes de intentarlo de nuevo."
        : "No se pudo consultar el saldo. Inténtalo de nuevo."
    );
  }
  const result = previewSchema.safeParse(data);
  if (!result.success)
    return fail(
      "INVALID_RESPONSE",
      "No se pudo comprobar el resultado. Consulta el historial."
    );
  if (confirm) {
    for (const path of [
      "/inventory",
      "/inventory/movements",
      "/inventory/assign",
      "/inventory/return",
    ])
      revalidatePath(path);
    revalidatePath("/materials");
    revalidatePath("/materials/[id]", "page");
    revalidatePath("/technicians");
    revalidatePath("/technicians/[id]", "page");
  }
  return { ok: true, data: result.data };
}
export async function previewAdjustment(input: unknown) {
  return runAdjustment(input, false);
}
export async function adjustStock(input: unknown) {
  return runAdjustment(input, true);
}
