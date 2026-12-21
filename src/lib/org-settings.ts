import "server-only";
import { requireUser } from "./auth/session";
import { createClient } from "./supabase/server";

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
