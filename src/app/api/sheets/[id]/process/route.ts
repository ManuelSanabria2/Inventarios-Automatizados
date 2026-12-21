import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// 5.1 registra la petición de lectura. El inicio y el resultado de la
// extracción pertenecen al procesador de 5.2, no al navegador.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const origin = request.headers.get("origin");
  // Next puede normalizar la URL interna a localhost. Usar el host de la solicitud.
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      (!URL.canParse(origin) ||
        new URL(origin).host !== request.headers.get("host")))
  )
    return Response.json({ error: "ORIGIN" }, { status: 403 });
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return Response.json({ error: "INVALID_ID" }, { status: 400 });
  const db = await createClient();
  const { data, error } = await db.rpc("request_sheet_processing", {
    p_id: id,
  });
  if (error) {
    const status =
      error.message === "RATE_LIMIT"
        ? 429
        : error.message === "SHEET_NOT_FOUND"
          ? 404
          : 503;
    return Response.json(
      { error: status === 429 ? "RATE_LIMIT" : "REQUEST_FAILED" },
      { status }
    );
  }
  revalidatePath("/sheets");
  return Response.json(
    { id, status: data },
    { status: data === "queued" ? 202 : 200 }
  );
}
