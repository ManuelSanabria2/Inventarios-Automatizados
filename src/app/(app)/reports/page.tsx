import Link from "next/link";
import { AppShell, EmptyState, type ComboboxOption } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getInstallations, getTechnicians } from "@/lib/team";
import { materialChoices, warehouseChoices } from "@/lib/inventory";
import {
  parseReportFilters,
  parseReportData,
  type ReportKind,
} from "@/lib/domain/reports";
import type { SearchParams } from "@/lib/domain/materials";
import { statusLabel } from "../sheets/status";
import { Report } from "./report";

async function choicesFor(kind: ReportKind): Promise<ComboboxOption[]> {
  switch (kind) {
    case "installation":
      return (await getInstallations()).map((i) => ({
        value: i.id,
        label: i.code + " · " + i.name,
      }));
    case "technician":
      return (await getTechnicians()).map((t) => ({
        value: t.id,
        label: t.full_name,
        hint: t.phone ?? undefined,
      }));
    case "material":
      return materialChoices();
    case "inventory":
      return warehouseChoices();
    case "sheets":
      return [];
  }
}

function InvalidFilters() {
  return (
    <AppShell title="Reportes" activeHref="/settings">
      <EmptyState
        title="Revisa los filtros"
        description="Verifica la selección y el orden de las fechas."
        action={
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary"
            href="/reports"
          >
            Volver a los reportes
          </Link>
        }
      />
    </AppShell>
  );
}

export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const parsed = parseReportFilters(await searchParams);
  if (!parsed.success) return <InvalidFilters />;
  const filters = parsed.data;
  const { kind, filter, from, to } = filters;
  const db = await createClient();
  const [result, choices] = await Promise.all([
    db.rpc("report_data", {
      p_kind: kind,
      p_filter: filter || undefined,
      p_from: from || undefined,
      p_to: to || undefined,
    }),
    choicesFor(kind),
  ]);
  if (result.error) throw new Error("No se pudo consultar el reporte.");
  if (filter && !choices.some((c) => c.value === filter))
    return <InvalidFilters />;
  const data = parseReportData(kind, result.data);
  if (kind === "sheets") {
    for (const row of data.rows)
      row.status = statusLabel(String(row.status), null);
  }
  return (
    <AppShell title="Reportes" subtitle="Hora de Bogotá" activeHref="/settings">
      <Report
        key={JSON.stringify(filters)}
        filters={filters}
        choices={choices}
        data={data}
      />
    </AppShell>
  );
}
