import "server-only";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Technician, Installation } from "@/lib/domain/team";

// Las listas y los selectores buscan también fuera de la primera página de PostgREST.
async function readPages<T>(
  read: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
) {
  const items: T[] = [];
  const size = 500;
  for (;;) {
    const { data, error } = await read(items.length, items.length + size - 1);
    if (error || !data) throw new Error("No se pudo consultar el equipo.");
    items.push(...data);
    if (data.length < size) return items;
  }
}
export async function getTechnicians() {
  const { orgId } = await requireUser();
  const db = await createClient();
  return readPages<Technician>((from, to) =>
    db
      .from("technician_overview")
      .select("id,full_name,phone,is_active,item_count,has_negative")
      .eq("org_id", orgId)
      .order("is_active", { ascending: false })
      .order("full_name")
      .order("id")
      .range(from, to)
  );
}
export async function getInstallations() {
  const { orgId } = await requireUser();
  const db = await createClient();
  return readPages<Installation>((from, to) =>
    db
      .from("installations")
      .select("id,code,name,address,status")
      .eq("org_id", orgId)
      .order("status", { ascending: false })
      .order("name")
      .order("id")
      .range(from, to)
  );
}
