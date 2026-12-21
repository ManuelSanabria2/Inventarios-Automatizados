import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { readPages } from "@/lib/read-pages";
import type { Tables } from "@/lib/types/database";

export async function materialChoices(activeOnly = false) {
  const { orgId } = await requireUser();
  const db = await createClient();
  const materials = await readPages<
    Pick<Tables<"materials">, "id" | "code" | "name" | "unit">
  >((from, to) => {
    const request = db
      .from("materials")
      .select("id,code,name,unit")
      .eq("org_id", orgId);
    if (activeOnly) request.eq("is_active", true);
    return request.order("code").range(from, to);
  });
  return materials.map((m) => ({
    value: m.id,
    label: m.code + " · " + m.name,
    hint: m.unit,
  }));
}
export async function warehouseChoices() {
  const { orgId } = await requireUser();
  const db = await createClient();
  const rows = await readPages<
    Pick<Tables<"warehouses">, "id" | "name" | "kind">
  >((from, to) =>
    db
      .from("warehouses")
      .select("id,name,kind")
      .eq("org_id", orgId)
      .order("kind")
      .order("name")
      .order("id")
      .range(from, to)
  );
  return rows.map((w) => ({
    value: w.id,
    label: w.name,
    hint: w.kind === "main" ? "Principal" : "Técnico",
  }));
}
export async function installationActivity(technician: string) {
  const { orgId } = await requireUser();
  const db = await createClient();
  return readPages<Tables<"installation_activity">>((from, to) =>
    db
      .from("installation_activity")
      .select("*")
      .eq("org_id", orgId)
      .eq("technician_id", technician)
      .order("installation_code")
      .order("material_code")
      .range(from, to)
  );
}
