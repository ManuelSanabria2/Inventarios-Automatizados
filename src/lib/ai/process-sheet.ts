import "server-only";
import { downloadOriginal } from "@/lib/download-original";
import { getServerEnv } from "@/lib/env";
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";
import { resolveSheetLines } from "./resolve-sheet-lines";
import { extractSheet, ExtractionError } from "./gemini-client";

import { readingMessages as messages } from "./reading-messages";

type Db = Awaited<ReturnType<typeof createClient>>;
type Attempt =
  Database["public"]["Functions"]["start_sheet_extraction"]["Returns"][number];

export async function processSheet(
  db: Db,
  orgId: string,
  id: string,
  item: Attempt
) {
  const start = Date.now();
  let stage: keyof typeof messages = "DOWNLOAD_FAILED";
  try {
    const file = await downloadOriginal(
      db,
      orgId,
      id,
      item,
      getServerEnv().MAX_UPLOAD_MB
    );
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
