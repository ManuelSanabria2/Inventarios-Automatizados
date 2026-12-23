import type { createClient } from "@/lib/supabase/server";

export const importLimitError = {
  ok: false,
  error: {
    code: "RATE_LIMIT",
    message:
      "Demasiadas solicitudes de importación. Espera un minuto y vuelve a intentarlo.",
  },
} as const;

export async function checkImportLimit(
  db: Awaited<ReturnType<typeof createClient>>
) {
  try {
    const result = await db.rpc("take_import_slot", { p_scope: "action" });
    if (!result.error && result.data === true) return null;
    if (!result.error && result.data === false) return importLimitError;
  } catch {
    // Sin una reserva confirmada no se consulta ni se escribe el lote.
  }
  return {
    ok: false,
    error: {
      code: "LIMIT_UNAVAILABLE",
      message: "No se pudo autorizar la importación. Inténtalo de nuevo.",
    },
  } as const;
}
