"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  buildTemplate,
  mapColumns,
  readWorkbook,
  validateRows,
  type CatalogRow,
} from "@/lib/domain/excel";
import { labels } from "@/lib/domain/excel/columns";
import {
  catalogBatches,
  type ImportProblem,
  type BatchSummary,
} from "@/lib/domain/excel/catalog-import";
import { checkCatalogCodes, importCatalog } from "./actions";
import { Problems, Preview, Summary } from "./preview";

type FilePreview = {
  fileName: string;
  batches: CatalogRow[][];
  errors: ImportProblem[];
  created: number;
  updated: number;
};
const blank: BatchSummary = {
  created: 0,
  updated: 0,
  skipped: 0,
  aliasConflicts: 0,
  errors: [],
};

function download() {
  const url = URL.createObjectURL(
    new Blob([buildTemplate("catalog")], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "plantilla-catalogo.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function inspect(file: File): Promise<FilePreview> {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name))
    throw new Error("Selecciona un archivo .xlsx, .xls o .csv.");
  const { headers, rows } = readWorkbook(await file.arrayBuffer());
  const { mapping, missing } = mapColumns(headers, "catalog");
  if (missing.length)
    throw new Error(
      "Faltan columnas obligatorias. Agrega " +
        missing.map((field) => labels[field]).join(", ") +
        "."
    );
  if (!rows.length) throw new Error("El archivo no tiene filas con datos.");
  const result = validateRows(rows, mapping, "catalog", {
    existingCodes: new Set<string>(),
  });
  const byRow = new Map<number, string[]>();
  for (const issue of result.errors) {
    const messages = byRow.get(issue.rowNumber) ?? [];
    messages.push(issue.column + " · " + issue.message);
    byRow.set(issue.rowNumber, messages);
  }
  const errors = Array.from(byRow, ([rowNumber, messages]) => ({
    rowNumber,
    message: messages.join(" "),
  }));
  const batches = catalogBatches(result.validRows);
  let updated = 0;
  for (const batch of batches) {
    const response = await checkCatalogCodes(batch.map((row) => row.code));
    if (!response.ok) throw new Error(response.error.message);
    const current = new Set(response.data);
    for (const row of batch)
      if (current.has(row.code)) {
        row.action = "update";
        updated++;
      }
  }
  return {
    fileName: file.name,
    batches,
    errors,
    created: result.validRows.length - updated,
    updated,
  };
}

export function CatalogImport() {
  const [file, setFile] = useState<FilePreview>();
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [summary, setSummary] = useState(blank);
  const count = file?.batches.length ?? 0;
  const valid = file ? file.created + file.updated : 0;

  function reset() {
    setFile(undefined);
    setError("");
    setCompleted(0);
    setSummary(blank);
  }
  async function select(input: File) {
    reset();
    setReading(true);
    try {
      setFile(await inspect(input));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo leer el archivo. Vuelve a intentarlo."
      );
    } finally {
      setReading(false);
    }
  }
  async function save() {
    if (!file || !valid || saving) return;
    setError("");
    setSaving(true);
    try {
      for (let i = completed; i < file.batches.length; i++) {
        const result = await importCatalog(file.batches[i]);
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        const data = result.data;
        setSummary((prev) => ({
          created: prev.created + data.created,
          updated: prev.updated + data.updated,
          skipped: prev.skipped + data.skipped,
          aliasConflicts: prev.aliasConflicts + data.aliasConflicts,
          errors: [...prev.errors, ...data.errors],
        }));
        setCompleted(i + 1);
      }
    } catch {
      setError(
        "Se interrumpió la conexión. Puedes reintentar desde el último lote sin confirmar."
      );
    } finally {
      setSaving(false);
    }
  }

  if (file && count > 0 && completed === count) {
    const errors = [...file.errors, ...summary.errors].sort(
      (a, b) => a.rowNumber - b.rowNumber
    );
    return (
      <div className="space-y-5">
        <Card className="p-5">
          <h2 className="text-xl font-semibold">Importación finalizada</h2>
          <p className="mt-2 wrap-anywhere text-sm text-foreground-muted">
            {file.fileName} · {completed} de {count} lotes procesados
          </p>
          <p className="mt-2 text-sm">
            Los saldos de inventario se conservaron.
          </p>
        </Card>
        <Summary
          items={[
            ["Creados", summary.created],
            ["Actualizados", summary.updated],
            ["Omitidos", file.errors.length + summary.skipped],
            ["Alias en conflicto", summary.aliasConflicts],
          ]}
        />
        {summary.aliasConflicts > 0 && (
          <p role="status">
            Los alias en conflicto se conservaron en sus materiales originales.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Link
            href="/materials"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
          >
            Ver catálogo
          </Link>
          <Button variant="outline" onClick={reset}>
            Importar otro archivo
          </Button>
        </div>
        <Problems errors={errors} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Archivo de materiales</h2>
          <Button variant="outline" onClick={download}>
            Descargar plantilla
          </Button>
        </div>
        <p className="text-sm text-foreground-muted">
          Incluye código, nombre y unidad en la primera hoja. Puedes agregar
          categoría, stock mínimo y alias separados por punto y coma.
        </p>
        <label className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={reading || saving}
            aria-label="Seleccionar archivo"
            className="peer sr-only"
            onChange={(event) => {
              const input = event.target.files?.[0];
              event.target.value = "";
              if (input) void select(input);
            }}
          />
          <span className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-surface-muted px-4 text-sm font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-disabled:cursor-wait peer-disabled:opacity-60">
            {file ? "Cambiar archivo" : "Seleccionar archivo"}
          </span>
          <span className="text-sm text-foreground-muted wrap-anywhere">
            {file?.fileName ?? "Excel o CSV · Máximo 5000 filas"}
          </span>
        </label>
      </Card>
      {reading && (
        <p role="status">Leyendo el archivo y comprobando los códigos…</p>
      )}
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
      {file && (
        <>
          <Summary
            items={[
              ["Filas válidas", valid],
              ["A crear", file.created],
              ["A actualizar", file.updated],
              ["Con errores", file.errors.length],
            ]}
          />
          <Card className="p-4 space-y-3">
            <p className="text-sm">
              Solo se modifica el catálogo. Se conservan los saldos, los alias
              existentes y los valores opcionales que dejes en blanco.
            </p>
            <p className="font-medium" role="status">
              {file.errors.length === 1
                ? "Se omitirá 1 fila con errores."
                : "Se omitirán " + file.errors.length + " filas con errores."}
            </p>
            {(saving || completed > 0) && (
              <div role="status">
                <p className="text-sm">
                  {saving
                    ? "Procesando lote " +
                      Math.min(completed + 1, count) +
                      " de " +
                      count
                    : "Lotes confirmados " + completed + " de " + count}
                </p>
                <progress
                  className="w-full accent-primary"
                  aria-label="Lotes confirmados"
                  value={completed}
                  max={count}
                />
              </div>
            )}
            <Button
              className="w-full sm:w-auto"
              disabled={!valid}
              loading={saving}
              loadingText="Importando…"
              onClick={save}
            >
              {error ? "Reintentar lote" : "Importar"}
            </Button>
          </Card>
          <Preview
            rows={file.batches.flat().slice(0, 10)}
            errors={file.errors}
            total={valid}
          />
        </>
      )}
    </div>
  );
}
