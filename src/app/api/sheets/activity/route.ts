import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid());
const activity = z.object({
  count: z.int().nonnegative(),
  pending: ids,
  stuck: ids,
  ready: ids,
  failed: ids,
});

export async function POST(request: Request) {
  await requireUser();
  const watched = ids
    .max(500)
    .safeParse(await request.json().catch(() => null));
  if (!watched.success) return new Response(null, { status: 400 });
  const db = await createClient();
  const { data, error } = await db.rpc("sheet_activity", {
    p_watched: watched.data,
  });
  const result = activity.safeParse(data);
  if (error || !result.success) return new Response(null, { status: 503 });
  return Response.json(result.data, {
    headers: { "Cache-Control": "no-store" },
  });
}
