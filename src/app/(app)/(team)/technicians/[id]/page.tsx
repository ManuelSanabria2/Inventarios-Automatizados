import { installationActivity } from "@/lib/inventory";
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
  const [result, activity] = await Promise.all([
    loadStock(id),
    installationActivity(id),
  ]);
  const byWork = Map.groupBy(activity, (row) => row.installation_id);
  if (!result.ok) throw new Error(result.error.message);
  const link = "inline-flex min-h-11 items-center font-semibold text-primary";
  return (
    <AppShell title="Bodega del técnico" subtitle={tech.full_name}>
      <div className="space-y-4">
        <div className="flex flex-wrap justify-between gap-3 text-sm">
          <Link href="/technicians" className={link}>
            ← Equipo
          </Link>
          <Link href="/inventory?tab=technicians" className={link}>
            Por técnico
          </Link>
        </div>
        <h2 className="text-xl font-semibold wrap-anywhere">
          {tech.full_name} {!tech.is_active && <Badge>Inactivo</Badge>}
        </h2>
        <Link href={"/inventory/movements?technician=" + id} className={link}>
          Ver movimientos
        </Link>
        {result.data.some((row) => row.balance < 0) && (
          <div
            role="alert"
            className="rounded-xl border border-error-border bg-error-bg p-4 text-error-fg"
          >
            <Badge variant="error">Saldo negativo</Badge> Revisa las entregas y
            los consumos antes de ajustar.
          </div>
        )}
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
        <h2 className="text-lg font-semibold">Material por instalación</h2>
        <p className="text-sm text-foreground-muted">
          Solo incluye movimientos vinculados a una obra. Los consumos
          descuentan las hojas anuladas.
        </p>
        {byWork.size === 0 && <p>Sin movimientos asociados a instalaciones.</p>}
        {Array.from(byWork, ([workId, rows]) => (
          <Card
            key={workId}
            className="divide-y divide-border-subtle wrap-anywhere"
          >
            <h3 className="p-4 font-semibold">
              {rows[0]?.installation_code} · {rows[0]?.installation_name}
            </h3>
            {rows.map((row) => (
              <div className="p-4" key={row.material_id}>
                <p className="font-medium">
                  {row.material_code} · {row.material_name}
                </p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  {(
                    [
                      ["Asignado", row.assigned],
                      ["Devuelto", row.returned],
                      ["Consumido", row.consumed],
                    ] as const
                  ).map(([label, qty]) => (
                    <div key={label}>
                      <dt className="text-foreground-muted">{label}</dt>
                      <dd className="font-semibold">
                        {formatQuantity(qty ?? 0)} {row.unit}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
