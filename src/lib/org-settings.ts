import "server-only";
import { requireUser } from "./auth/session";
import { createClient } from "./supabase/server";
import type { OrgSettings } from "./settings-schema";

export async function getOrgSettings(): Promise<OrgSettings> {
  const { orgId } = await requireUser();
  const db = await createClient();
  const { data, error } = await db
    .from("org_settings")
    .select(
      "match_auto_threshold,match_review_threshold,low_confidence_threshold,outlier_factor,outlier_min_samples"
    )
    .eq("org_id", orgId)
    .single();
  if (error) throw new Error("No se pudieron cargar los ajustes.");
  return data;
}

export async function getOrganization() {
  const { orgId } = await requireUser();
  const db = await createClient();
  const { data, error } = await db
    .from("organizations")
    .select("name")
    .eq("id", orgId)
    .single();
  if (error) throw new Error("No se pudo consultar la organización.");
  return data;
}
