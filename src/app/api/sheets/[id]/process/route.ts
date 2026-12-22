import { after } from "next/server";
import { z } from "zod";
import { processSheet } from "@/lib/ai/process-sheet";
import { requireUser } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

// Vercel con Fluid Compute. Incluye descarga, 50 s de IA y escrituras de cierre.
export const maxDuration = 120;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const origin = request.headers.get("origin");
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      (!URL.canParse(origin) ||
        new URL(origin).host !== request.headers.get("host")))
  )
    return Response.json({ error: "ORIGIN" }, { status: 403 });
  const { orgId } = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return Response.json({ error: "INVALID_ID" }, { status: 400 });
  const db = await createClient();
  // La RPC verifica la organización de auth.uid() y reserva la hoja antes de responder.
  const { data, error } = await db
    .rpc("start_sheet_extraction", {
      p_id: id,
      p_model: getServerEnv().GEMINI_MODEL,
    })
    .single();
  if (error || !data)
    return Response.json({ error: "REQUEST_FAILED" }, { status: 503 });
  switch (data.outcome) {
    case "RATE_LIMIT":
      return Response.json(
        { error: "RATE_LIMIT" },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    case "NOT_FOUND":
      return Response.json({ error: "SHEET_NOT_FOUND" }, { status: 404 });
    case "STARTED":
      after(() => processSheet(db, orgId, id, data));
      return Response.json({ id, status: "processing" }, { status: 202 });
    default:
      return Response.json({ error: "SHEET_NOT_PROCESSABLE" }, { status: 409 });
  }
}
