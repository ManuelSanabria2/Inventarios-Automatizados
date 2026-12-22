import "server-only";
import { z } from "zod";
import { codeTokens, resolveLine } from "@/lib/domain/matching";
import type { createClient } from "@/lib/supabase/server";
import type { Extraction } from "./extraction-schema";

const material = { code: z.string(), name: z.string(), unit: z.string() };
const contextSchema = z.object({
  settings: z.object({
    match_auto_threshold: z.number(),
    match_review_threshold: z.number(),
  }),
  materials: z.array(
    z.object({ ...material, id: z.uuid(), is_active: z.literal(true) })
  ),
  hits: z.array(
    z
      .array(
        z.object({
          ...material,
          material_id: z.uuid(),
          score: z.number().min(0).max(1),
          matched_on: z.enum(["name", "alias"]),
          exact_alias: z.boolean(),
        })
      )
      .max(3)
  ),
});

// Se ejecuta con la sesión que reservó la hoja. Las líneas aún están en
// memoria para guardar extracción y resolución en una única transacción.
export async function resolveSheetLines(
  sheetId: string,
  lines: Extraction["lines"],
  startedAt: string,
  db: Awaited<ReturnType<typeof createClient>>
) {
  if (!lines.length) return [];
  const texts = lines.map((line) => line.description);
  const { data, error } = await db
    .rpc("sheet_matching_context", {
      p_id: sheetId,
      p_started_at: startedAt,
      p_texts: texts,
      p_codes: [...new Set(texts.flatMap(codeTokens))],
    })
    .abortSignal(AbortSignal.timeout(15_000));
  const context = contextSchema.safeParse(data);
  if (error || !context.success || context.data.hits.length !== lines.length)
    throw new Error("MATCH_FAILED");
  const { materials, hits, settings } = context.data;
  const byCode = new Map(materials.map((m) => [m.code, m]));
  return lines.map((line, i) => ({
    ...line,
    match: resolveLine(
      line.description,
      hits[i]!,
      byCode,
      settings,
      line.legibility
    ),
  }));
}
