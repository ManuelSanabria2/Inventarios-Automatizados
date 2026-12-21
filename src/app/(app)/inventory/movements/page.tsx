import Link from "next/link";
import { AppShell, Card, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getTechnicians, getInstallations } from "@/lib/team";
import { materialChoices } from "@/lib/inventory";
import {
  historyFilters,
  localTime,
  movementNames,
  signed,
} from "@/lib/domain/inventory";
import {
  pageSize,
  buildMaterialFilter,
  type SearchParams,
} from "@/lib/domain/materials";
import type { Tables } from "@/lib/types/database";
import { HistoryForm } from "./filters";

const link =
  "inline-flex items-center min-h-11 text-primary font-medium text-sm";
function MovementCard({ row }: { row: Tables<"movement_history"> }) {
  return (
    <Card className="p-4 space-y-3 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {movementNames[row.movement_type as keyof typeof movementNames]}
        </h2>
        <strong className="text-lg tabular-nums">
          {signed(row.quantity)} {row.unit}
        </strong>
      </div>
      <p className="font-medium text-sm">
        {row.material_code} · {row.material_name}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 border-y border-border-subtle py-3 text-sm [&_dt]:text-foreground-muted">
        <dt>Bodega</dt>
        <dd>{row.warehouse_name}</dd>
        {row.technician_name && (
          <>
            <dt>Técnico</dt>
            <dd>{row.technician_name}</dd>
          </>
        )}
        {row.installation_code && (
          <>
            <dt>Instalación</dt>
            <dd>
              {row.installation_code} · {row.installation_name}
            </dd>
          </>
        )}
        <dt>Referencia</dt>
        <dd>{row.reference || "Sin referencia"}</dd>
        <dt>Motivo</dt>
        <dd>{row.reason || "Sin motivo registrado"}</dd>
      </dl>
      <div className="flex flex-wrap justify-between gap-1 text-sm text-foreground-muted">
        <span>{row.author_name || row.created_by}</span>
        <time dateTime={row.created_at}>{localTime(row.created_at)}</time>
      </div>
      {row.sheet_id && (
        <Link className={link} href={"/sheets/" + row.sheet_id}>
          Ver hoja →
        </Link>
      )}
    </Card>
  );
}
export default async function Movements({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { orgId } = await requireUser();
  const params = await searchParams;
  const { page } = buildMaterialFilter(params);
  const filters = historyFilters(params);
  const { material, technician, installation, type, from, to } = filters;
  const start = (page - 1) * pageSize;
  const db = await createClient();
  const query = db
    .from("movement_history")
    .select("*", { count: "exact" })
    .eq("org_id", orgId);
  if (material) query.eq("material_id", material);
  if (technician) query.eq("technician_id", technician);
  if (installation) query.eq("installation_id", installation);
  if (type) query.eq("movement_type", type);
  if (from) query.gte("local_date", from);
  if (to) query.lte("local_date", to);
  const [{ data, error, count }, materials, people, works] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + pageSize - 1),
    materialChoices(),
    getTechnicians(),
    getInstallations(),
  ]);
  if (error) throw new Error("No se pudo cargar el historial.");
  const choices = {
    material: materials,
    technician: people.map((t) => ({
      value: t.id,
      label: t.full_name,
      hint: t.phone ?? undefined,
    })),
    installation: works.map((i) => ({
      value: i.id,
      label: i.code + " · " + i.name,
    })),
  };
  const href = (n: number) => ({
    pathname: "/inventory/movements",
    query: { ...filters, page: n },
  });
  const total = count ?? 0;
  return (
    <AppShell
      title="Movimientos"
      subtitle="Hora de Bogotá"
      actions={
        <Link className={link} href="/inventory">
          Inventario
        </Link>
      }
    >
      <div className="space-y-4">
        <Card className="p-4">
          <HistoryForm
            key={JSON.stringify(filters)}
            filters={filters}
            choices={choices}
          />
        </Card>
        <p className="text-sm text-foreground-muted">
          {total === 1 ? "1 movimiento" : total + " movimientos"}
        </p>
        {!data.length ? (
          <EmptyState
            title="Sin movimientos"
            description="Prueba con otras fechas o revisa los filtros."
            action={
              <Link className={link} href="/inventory/movements">
                Ver todo el historial
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.map((row) => (
              <MovementCard key={row.id} row={row} />
            ))}
          </div>
        )}
        <nav
          className="flex items-center justify-between"
          aria-label="Páginas de movimientos"
        >
          {page > 1 ? (
            <Link className={link} href={href(page - 1)}>
              Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm">
            Página {page} de {Math.max(1, Math.ceil(total / pageSize))}
          </span>
          {start + pageSize < total ? (
            <Link className={link} href={href(page + 1)}>
              Siguiente
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </div>
    </AppShell>
  );
}
