import Link from "next/link";
import { readPage } from "@/lib/read-pages";
import { Pagination } from "@/components/domain/pagination";
import { AppShell, Card, EmptyState, FilterPanel } from "@/components/ui";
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
function MovementRow({ row }: { row: Tables<"movement_history"> }) {
  return (
    <li className="space-y-1 px-4 py-3 text-sm wrap-anywhere">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-sans text-base font-medium text-foreground">
          {row.material_name}{" "}
          <span className="code-label">{row.material_code}</span>
        </h2>
        <strong className="shrink-0 text-base font-semibold tabular-nums">
          {signed(row.quantity)} {row.unit}
        </strong>
      </div>
      <p>
        {[
          movementNames[row.movement_type as keyof typeof movementNames],
          row.warehouse_name,
          row.technician_name !== row.warehouse_name && row.technician_name,
          row.installation_code &&
            row.installation_code + " · " + row.installation_name,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {row.reference && (
        <p className="text-foreground-muted">Referencia: {row.reference}</p>
      )}
      {row.reason && (
        <p className="text-foreground-muted">Motivo: {row.reason}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-foreground-muted">
        <span>
          <time dateTime={row.created_at}>{localTime(row.created_at)}</time>
          {" · "}
          {row.author_name || row.created_by}
        </span>
        {row.sheet_id && (
          <Link className={link} href={"/sheets/" + row.sheet_id}>
            Ver hoja →
          </Link>
        )}
      </div>
    </li>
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
  const [result, materials, people, works] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + pageSize - 1),
    materialChoices(),
    getTechnicians(),
    getInstallations(),
  ]);
  const { data, total, href } = readPage(
    result,
    page,
    "/inventory/movements",
    filters
  );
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
        <Card className="px-4 py-2 md:py-4">
          <FilterPanel
            key={JSON.stringify(filters)}
            count={Object.values(filters).filter(Boolean).length}
          >
            <HistoryForm filters={filters} choices={choices} />
          </FilterPanel>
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
          <Card>
            <ul className="divide-y divide-border-subtle">
              {data.map((row) => (
                <MovementRow key={row.id} row={row} />
              ))}
            </ul>
          </Card>
        )}
        <Pagination page={page} total={total} href={href} />
      </div>
    </AppShell>
  );
}
