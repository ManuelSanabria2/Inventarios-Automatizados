"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { settingsSchema } from "@/lib/settings-schema";
import type { Result } from "@/lib/auth/actions";

export async function saveSettings(form: FormData): Promise<Result> {
  await requireUser();
  const parsed = settingsSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!parsed.success)
    return {
      ok: false,
      error: {
        code: "INVALID_SETTINGS",
        message: parsed.error.issues[0]?.message ?? "Revisa los ajustes.",
      },
    };
  const v = parsed.data;
  const db = await createClient();
  const { error } = await db.rpc("save_org_settings", {
    p_company: v.company,
    p_full_name: v.fullName,
    p_auto: v.match_auto_threshold,
    p_review: v.match_review_threshold,
    p_confidence: v.low_confidence_threshold,
    p_factor: v.outlier_factor,
    p_samples: v.outlier_min_samples,
  });
  if (error)
    return {
      ok: false,
      error: {
        code: "SAVE_FAILED",
        message: "No se pudieron guardar los cambios. Inténtalo de nuevo.",
      },
    };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true, data: "Cambios guardados." };
}
