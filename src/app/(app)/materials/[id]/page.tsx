import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { AppShell, Card, Badge } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatQuantity } from "@/lib/domain/materials";
import { MaterialEditor } from "../material-editor";
import { AliasManager, StatusButton } from "./controls";

export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { orgId } = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [material, balances, aliases, categories] = await Promise.all([
    db
      .from("materials")
      .select(
        "id,name,code,category,unit,min_stock,max_reasonable_qty,is_active"
      )
      .eq("org_id", orgId)
      .eq("id", id)
      .maybeSingle(),
    db.rpc("material_balances", { p_material_id: id }),
    db
      .from("material_aliases")
      .select("id,alias,source")
      .eq("org_id", orgId)
      .eq("material_id", id)
      .order("normalized_alias"),
    db.rpc("material_categories"),
  ]);
  if (material.error || balances.error || aliases.error || categories.error)
    throw new Error("No se pudo consultar el material.");
  const item = material.data;
  if (!item) notFound();
  const amount = (value: number | null) =>
    value === null ? "Sin definir" : formatQuantity(value) + " " + item.unit;
  return (
    <AppShell title="Detalle del material">
      <Link
        href="/materials"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
      >
        ← Volver al catálogo
      </Link>
      <div className="grid items-start gap-5 lg:grid-cols-2 wrap-anywhere">
        <Card className="space-y-5 p-5 lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm text-foreground-muted">
              {item.code}
            </span>
            <Badge
              className="shrink-0"
              variant={item.is_active ? "ok" : "neutral"}
            >
              {item.is_active ? "Activo" : "Inactivo"}
            </Badge>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">{item.name}</h2>
          <dl className="grid gap-4 grid-cols-2 sm:grid-cols-4">
            {[
              ["Categoría", item.category || "Sin categoría"],
              ["Unidad", item.unit],
              ["Stock mínimo", amount(item.min_stock)],
              ["Máximo razonable", amount(item.max_reasonable_qty)],
            ].map(([key, value]) => (
              <div key={key}>
                <dt className="text-sm text-foreground-muted">{key}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-3 border-t border-border-subtle pt-4">
            <MaterialEditor material={item} categories={categories.data} />
            <StatusButton id={id} active={item.is_active} />
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-lg font-semibold">Saldos por bodega</h2>
          <dl className="mt-3 divide-y divide-border-subtle">
            {balances.data.map((b) => (
              <div
                className="flex justify-between gap-3 py-3"
                key={b.warehouse_id}
              >
                <dt>{b.warehouse_name}</dt>
                <dd className="font-semibold tabular-nums text-right">
                  {amount(b.balance)}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        <AliasManager id={id} aliases={aliases.data} />
      </div>
    </AppShell>
  );
}
