"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, useRef } from "react";
import {
  Button,
  Card,
  Combobox,
  FilterPanel,
  Input,
  ResponsiveList,
  Select,
  type ComboboxOption,
  type ResponsiveColumn,
} from "@/components/ui";
import { formatQuantity, pageSize } from "@/lib/domain/materials";
import {
  reportKinds,
  reportNames,
  filterLabels,
  localDay,
  reportColumns,
  type ReportRow,
  type ReportFilters,
  type ReportData,
} from "@/lib/domain/reports";

type Props = {
  filters: ReportFilters;
  choices: ComboboxOption[];
  data: ReportData;
};

const placeholders = {
  installation: "Todas las instalaciones",
  technician: "Todos los técnicos",
  material: "Todos los materiales",
  inventory: "Todas las bodegas",
};

function columns(kind: ReportFilters["kind"]): ResponsiveColumn<ReportRow>[] {
  return reportColumns(kind).map(({ id, header, numeric }, i) => ({
    id,
    header,
    primary: i === 0,
    align: numeric ? "right" : "left",
    cell(row) {
      const value = row[id];
      if (id === "filename")
        return (
          <Link
            className="inline-flex min-h-11 items-center text-primary wrap-anywhere hover:underline"
            href={"/sheets/" + row.id}
          >
            {value}
          </Link>
        );
      if (id === "day" && typeof value === "string") return localDay(value);
      if (typeof value === "number")
        return (
          <span
            className={value < 0 ? "font-semibold text-error" : "font-semibold"}
          >
            {formatQuantity(value)}
          </span>
        );
      return value ?? "—";
    },
  }));
}

function ExportButton({
  data,
  filters,
  selection,
  disabled,
}: {
  data: ReportData;
  filters: ReportFilters;
  selection: string;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setFailed(false);
    setBusy(true);
    try {
      const { buildReportWorkbook } = await import("@/lib/domain/excel/report");
      const book = buildReportWorkbook(data, filters, selection);
      const url = URL.createObjectURL(
        new Blob([book], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = reportNames[filters.kind] + ".xlsx";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <Button
        variant="outline"
        disabled={disabled || !data.rows.length}
        loading={busy}
        loadingText="Preparando Excel…"
        onClick={download}
      >
        Exportar a Excel
      </Button>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-error">
          No se pudo crear el archivo. Vuelve a intentar la exportación.
        </p>
      )}
    </div>
  );
}

export function Report({ filters, choices, data }: Props) {
  const { kind } = filters;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState(filters);
  const [current, setCurrent] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const { filter, from, to } = values;
  const invalid = Boolean(from && to && from > to);
  const changed =
    filter !== filters.filter || from !== filters.from || to !== filters.to;
  const last = Math.ceil(data.rows.length / pageSize);
  const page = Math.min(current, last || 1);
  const rows = data.rows.slice((page - 1) * pageSize, page * pageSize);
  const selection =
    choices.find((c) => c.value === filters.filter)?.label ??
    (kind === "sheets" ? "" : placeholders[kind]);
  function go(url: string) {
    startTransition(() => router.push(url));
  }
  function turn(next: number) {
    setCurrent(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  function clear() {
    setValues({ kind, filter: "", from: "", to: "" });
    setCurrent(1);
    go("/reports?kind=" + kind);
  }
  return (
    <div className="min-w-0 space-y-4 wrap-anywhere">
      <Card className="space-y-4 p-4 sm:p-5">
        <Select
          label="Reporte"
          value={kind}
          disabled={pending}
          options={reportKinds.map((value) => ({
            value,
            label: reportNames[value],
          }))}
          onChange={(e) => go("/reports?kind=" + e.target.value)}
        />
        <FilterPanel
          count={
            [filters.filter, filters.from, filters.to].filter(Boolean).length
          }
        >
          <form
            className={
              kind === "inventory"
                ? "grid gap-3 sm:grid-cols-2"
                : kind === "sheets"
                  ? "grid grid-cols-2 gap-3"
                  : "grid grid-cols-2 gap-3 lg:grid-cols-3"
            }
            onSubmit={(event) => {
              event.preventDefault();
              if (!invalid) {
                setCurrent(1);
                go("/reports?" + new URLSearchParams(values));
              }
            }}
          >
            {kind !== "sheets" && (
              <div
                className={
                  "min-w-0 " +
                  (kind === "inventory" ? "" : "col-span-2 lg:col-span-1")
                }
              >
                <Combobox
                  label={filterLabels[kind]}
                  placeholder={placeholders[kind]}
                  options={choices}
                  value={filter}
                  onChange={(filter) => setValues({ ...values, filter })}
                />
              </div>
            )}
            {kind !== "inventory" && (
              <Input
                label="Desde"
                className="min-w-0 max-sm:px-2! max-sm:text-sm!"
                wrapperClassName="min-w-0"
                type="date"
                value={from}
                onChange={(e) => setValues({ ...values, from: e.target.value })}
              />
            )}
            <Input
              label={kind === "inventory" ? "Fecha de corte" : "Hasta"}
              className="min-w-0 max-sm:px-2! max-sm:text-sm!"
              wrapperClassName="min-w-0"
              type="date"
              value={to}
              onChange={(e) => setValues({ ...values, to: e.target.value })}
              error={
                invalid
                  ? "La fecha final debe ser igual o posterior a la inicial."
                  : undefined
              }
            />
            <div className="col-span-full flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-lg text-sm text-foreground-muted">
                {kind === "inventory"
                  ? "Deja la fecha vacía para ver el saldo actual o elige un día para ver el saldo al cierre."
                  : kind === "sheets"
                    ? "Se usa la fecha de la hoja. Si falta, se usa la fecha de subida."
                    : "Consumos por fecha de registro, sin hojas anuladas."}
                {kind === "technician" && " El saldo siempre es el actual."}
              </p>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={clear}
                  disabled={pending}
                >
                  Limpiar
                </Button>
                <Button
                  type="submit"
                  disabled={invalid}
                  loading={pending}
                  loadingText="Consultando…"
                >
                  Aplicar filtros
                </Button>
              </div>
            </div>
          </form>
        </FilterPanel>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            className="scroll-mt-20 font-semibold tracking-tight"
            ref={heading}
            tabIndex={-1}
          >
            {reportNames[kind]}
          </h2>
          <p aria-live="polite" className="text-sm text-foreground-muted">
            {data.rows.length === 1 ? "1 fila" : data.rows.length + " filas"}
            {data.sheetCount !== null &&
              " · " +
                (data.sheetCount === 1
                  ? "1 hoja incluida"
                  : data.sheetCount + " hojas incluidas")}
          </p>
        </div>
        <ExportButton
          data={data}
          filters={filters}
          selection={selection}
          disabled={pending || changed}
        />
      </div>
      {changed && (
        <p
          role="status"
          className="rounded-lg bg-warning-bg p-3 text-sm text-warning-fg"
        >
          Aplica los filtros para actualizar los resultados y exportarlos.
        </p>
      )}
      <ResponsiveList
        items={rows}
        columns={columns(kind)}
        getKey={(row, index) => row.id ?? String(index)}
        emptyTitle="Sin resultados"
        emptyDescription="Prueba con otro filtro o consulta todos los registros."
        emptyAction={
          filters.from || filters.to || filters.filter ? (
            <Button variant="outline" onClick={clear}>
              Quitar filtros
            </Button>
          ) : (
            <Link
              href={kind === "inventory" ? "/materials/import" : "/sheets/new"}
              className="inline-flex min-h-11 items-center font-semibold text-primary"
            >
              {kind === "inventory" ? "Importar catálogo" : "Subir hojas"}
            </Link>
          )
        }
      />
      {last > 1 && (
        <nav
          aria-label="Paginación"
          className="flex items-center justify-between gap-1 text-sm"
        >
          <Button
            variant="ghost"
            onClick={() => turn(page - 1)}
            disabled={page === 1}
          >
            Anterior
          </Button>
          <span aria-live="polite">
            Página {page} de {last}
          </span>
          <Button
            variant="ghost"
            onClick={() => turn(page + 1)}
            disabled={page === last}
          >
            Siguiente
          </Button>
        </nav>
      )}
    </div>
  );
}
