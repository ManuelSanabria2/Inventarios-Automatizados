import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell, Badge, Card, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatQuantity } from "@/lib/domain/materials";
import { loadStock } from "@/app/(app)/inventory/_transfer/actions";

export default async function TechnicianWarehouse({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { orgId } = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const { data: tech, error } = await db
    .from("technician_overview")
    .select("id,full_name,is_active")
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("No se pudo leer la bodega.");
  if (!tech) notFound();
  const result = await loadStock(id);
  if (!result.ok) throw new Error(result.error.message);
  const link = "inline-flex min-h-11 items-center font-semibold text-primary";
  return (
    <AppShell title="Bodega del técnico" subtitle={tech.full_name}>
      <div className="space-y-4">
        <div className="flex flex-wrap justify-between gap-3 text-sm">
          <Link href="/technicians" className={link}>
            ← Equipo
          </Link>
          <Link href="/inventory" className={link}>
            Bodega principal
          </Link>
        </div>
        <h2 className="text-xl font-semibold wrap-anywhere">
          {tech.full_name} {!tech.is_active && <Badge>Inactivo</Badge>}
        </h2>
        {result.data.length ? (
          <Card className="divide-y divide-border-subtle">
            {result.data.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-4 wrap-anywhere"
              >
                <div>
                  <Link className={link} href={"/materials/" + item.id}>
                    {item.code} · {item.name}
                  </Link>{" "}
                  {!item.is_active && <Badge>Inactivo</Badge>}
                </div>
                <div className="text-right">
                  <strong>
                    {formatQuantity(item.balance)} {item.unit}
                  </strong>
                  {item.balance < 0 && (
                    <div>
                      <Badge variant="error">Saldo negativo</Badge>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </Card>
        ) : (
          <EmptyState
            title="Bodega sin saldo"
            description="Este técnico no tiene materiales pendientes."
            action={
              <Link href="/inventory/assign" className={link}>
                Asignar material
              </Link>
            }
          />
        )}
      </div>
    </AppShell>
  );
}
