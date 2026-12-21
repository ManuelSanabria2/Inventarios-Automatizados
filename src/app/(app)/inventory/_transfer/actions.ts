"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  transferSchema,
  parseShortage,
  type Stock,
  type Shortage,
  type Mode,
} from "@/lib/domain/transfers";
import { formatQuantity } from "@/lib/domain/materials";

type Result<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: { code: string; message: string; shortage?: Shortage };
    };
function fail(code: string, message: string, shortage?: Shortage) {
  return { ok: false as const, error: { code, message, shortage } };
}
export async function loadStock(
  technicianId?: string
): Promise<Result<Stock[]>> {
  await requireUser();
  if (technicianId !== undefined && !z.uuid().safeParse(technicianId).success)
    return fail("INVALID_TECHNICIAN", "Selecciona un técnico válido.");
  const db = await createClient();
  const stock: Stock[] = [];
  for (;;) {
    const { data, error } = await db
      .rpc(
        "transfer_stock",
        technicianId ? { p_technician_id: technicianId } : {}
      )
      .order("code")
      .range(stock.length, stock.length + 499);
    if (error)
      return fail(
        "LOAD_FAILED",
        "No se pudo consultar el saldo. Inténtalo nuevamente."
      );
    stock.push(...data);
    if (data.length < 500) return { ok: true, data: stock };
  }
}

const receipt = z.object({ reference: z.uuid(), replayed: z.boolean() });
const messages: Record<string, string> = {
  INVALID_TECHNICIAN: "Revisa el técnico. Puede que esté inactivo y sin saldo.",
  INVALID_INSTALLATION:
    "La instalación no está disponible. Elige una abierta o deja el campo vacío.",
  INVALID_MATERIAL:
    "Un material ya no está disponible. Actualiza la lista antes de continuar.",
  INVALID_QUANTITY: "Revisa las cantidades.",
  IDEMPOTENCY_CONFLICT:
    "La clave ya se usó con otros datos. Revisa la bodega antes de hacer otra operación.",
};
async function transfer(
  mode: Mode,
  input: unknown
): Promise<Result<z.infer<typeof receipt>>> {
  await requireUser();
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      "INVALID_INPUT",
      "Revisa el técnico y las cantidades. Usa una sola línea por material."
    );
  const { technicianId, installationId, items, reason, reference } =
    parsed.data;
  const db = await createClient();
  const args = {
    p_technician_id: technicianId,
    p_items: items,
    p_reference: reference,
    ...(installationId ? { p_installation_id: installationId } : {}),
    ...(reason ? { p_reason: reason } : {}),
  };
  const { data, error } =
    mode === "assign"
      ? await db.rpc("assign_material", args)
      : await db.rpc("return_material", args);
  if (error?.message.startsWith("INSUFFICIENT_STOCK: ")) {
    const shortage = parseShortage(error.details);
    return fail(
      "INSUFFICIENT_STOCK",
      shortage
        ? "Saldo insuficiente para " +
            shortage.code +
            ". Disponible ahora: " +
            formatQuantity(shortage.available) +
            " " +
            shortage.unit +
            "."
        : "Saldo insuficiente para " +
            error.message.slice("INSUFFICIENT_STOCK: ".length) +
            ". Actualiza los saldos.",
      shortage
    );
  }
  if (error && messages[error.message])
    return fail(error.message, messages[error.message] ?? "Revisa los datos.");
  const result = receipt.safeParse(data);
  if (error || !result.success || result.data.reference !== reference)
    return fail(
      "UNCONFIRMED",
      "No se pudo verificar el resultado. Reintenta con la misma clave."
    );
  for (const path of [
    "/inventory",
    "/technicians",
    "/materials",
    "/inventory/assign",
    "/inventory/return",
    "/technicians/" + technicianId,
  ])
    revalidatePath(path);
  revalidatePath("/materials/[id]", "page");
  return { ok: true, data: result.data };
}
export async function assignMaterial(input: unknown) {
  return transfer("assign", input);
}
export async function returnMaterial(input: unknown) {
  return transfer("return", input);
}
