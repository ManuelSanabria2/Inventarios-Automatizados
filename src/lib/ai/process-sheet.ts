import "server-only";
import { createHash } from "node:crypto";
import {
  bucket,
  checkSignature,
  sheetPath,
  storedType,
} from "@/lib/domain/sheet-files";
import { getServerEnv } from "@/lib/env";
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";
import { resolveSheetLines } from "./resolve-sheet-lines";
import { extractSheet, ExtractionError } from "./gemini-client";

type Db = Awaited<ReturnType<typeof createClient>>;
type Attempt =
  Database["public"]["Functions"]["start_sheet_extraction"]["Returns"][number];

async function downloadOriginal(
  db: Db,
  orgId: string,
  id: string,
  item: Attempt
) {
  const mimeType = storedType.parse(item.mime_type);
  if (
    item.storage_path !== sheetPath(orgId, id, mimeType) ||
    item.file_size < 1 ||
    item.file_size > getServerEnv().MAX_UPLOAD_MB * 1024 * 1024
  )
    throw new Error("INVALID_FILE");
  const { data, error } = await db.storage.from(bucket).download(
    item.storage_path,
    {},
    {
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }
  );
  if (
    error ||
    !data ||
    data.size !== item.file_size ||
    data.type.split(";")[0] !== mimeType
  )
    throw new Error("INVALID_FILE");
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (
    !checkSignature(bytes, mimeType) ||
    createHash("sha256").update(bytes).digest("hex") !== item.file_hash
  )
    throw new Error("INVALID_FILE");
  return { bytes, mimeType };
}

const messages = {
  DOWNLOAD_FAILED:
    "No se pudo descargar o verificar el archivo original. Reintenta la lectura.",
  AI_UNAVAILABLE:
    "El servicio de lectura no está disponible. Intenta más tarde.",
  MATCH_FAILED:
    "No se pudo consultar el catálogo. Vuelve a intentar la lectura.",
  SAVE_FAILED: "No se pudo guardar la lectura. Vuelve a intentarlo.",
};

export async function processSheet(
  db: Db,
  orgId: string,
  id: string,
  item: Attempt
) {
  const start = Date.now();
  let stage: keyof typeof messages = "DOWNLOAD_FAILED";
  try {
    const file = await downloadOriginal(db, orgId, id, item);
    stage = "AI_UNAVAILABLE";
    const result = await extractSheet(file);
    stage = "MATCH_FAILED";
    const lines = await resolveSheetLines(
      id,
      result.lines,
      item.started_at,
      db
    );
    stage = "SAVE_FAILED";
    const { error } = await db
      .rpc("finish_sheet_extraction", {
        p_id: id,
        p_started_at: item.started_at,
        p_result: { ...result, lines },
      })
      .abortSignal(AbortSignal.timeout(10_000));
    // Un resultado false indica que la hoja ya cambió de estado o de intento.
    if (error) throw new Error(stage);
  } catch (error) {
    const code = error instanceof ExtractionError ? error.code : stage;
    const message =
      error instanceof ExtractionError ? error.message : messages[stage];
    console.error({ code, ms: Date.now() - start });
    // Si se perdió la respuesta de una escritura exitosa, nunca revertirla.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const saved = await db
          .from("sheets")
          .update({
            status: "failed",
            extraction_finished_at: new Date().toISOString(),
            extraction_error: message,
          })
          .eq("org_id", orgId)
          .eq("id", id)
          .eq("status", "processing")
          .eq("extraction_started_at", item.started_at)
          .abortSignal(AbortSignal.timeout(5000));
        if (!saved.error) return;
      } catch {
        // El mismo filtro hace seguro repetir la escritura si se cortó la conexión.
      }
    }
    console.error({ code: "FAILURE_NOT_SAVED", ms: Date.now() - start });
  }
}
