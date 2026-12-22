"use client";
import { useFilePickerReady } from "@/components/domain/import-file";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, Card, Input } from "@/components/ui";
import { Problems, Summary } from "@/components/domain/import-summary";
import { downloadTemplate } from "@/components/domain/import-file";
import {
  describeBatches,
  receiptSchema,
  type Progress,
  type StockReference,
} from "@/lib/domain/excel/stock-import";
import { importStockIn, stockProgress } from "./actions";
import { inspectStock, type StockFile } from "./inspect";
import { StockPreview } from "./preview";

export function StockImport() {
  const pickerReady = useFilePickerReady();
  const [text, setText] = useState("");
  const [file, setFile] = useState<StockFile>();
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const busy = useRef(false);
  const completed = progress?.completed ?? 0;
  const count = file?.batches.length ?? 0;
  const reference = receiptSchema.safeParse(text);

  function clear() {
    setFile(undefined);
    setProgress(undefined);
    setError("");
    setLocked(false);
    setUncertain(false);
  }
  async function select(input: File) {
    clear();
    setReading(true);
    try {
      setFile(await inspectStock(input));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    if (!reference.success || !file || !count || busy.current) return;
    busy.current = true;
    setSaving(true);
    setLocked(true);
    setError("");
    setUncertain(false);
    const ref: StockReference = {
      text: reference.data,
      importId: progress?.importId ?? file.importId,
      fileHash: file.fileHash,
      planHash: file.planHash,
      batch: completed + 1,
      total: count,
    };
    try {
      for (let i = completed; i < count; i++) {
        ref.batch = i + 1;
        const response = await importStockIn(file.batches[i], ref);
        if (!response.ok) throw new Error(response.error.message);
        setProgress(response.data);
        if (response.data.outcome !== "applied") break;
      }
    } catch (e) {
      const state = await stockProgress(ref).catch(() => null);
      if (state?.ok) {
        setProgress(state.data ?? undefined);
        setError(
          e instanceof Error
            ? e.message
            : "No se pudo guardar el lote. Puedes reintentar."
        );
      } else {
        setUncertain(true);
        setError(
          "No se pudo verificar el último lote. Reintenta con la misma referencia para comprobarlo sin volver a sumar."
        );
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  if (file && progress && progress.completed === progress.total) {
    const duplicate = progress.outcome === "duplicate";
    // Al reintentar pudo cambiar el catálogo, pero el archivo sigue siendo el mismo.
    const omitted =
      file.totals.length + file.errors.length - progress.appliedRows;
    return (
      <div className="space-y-5">
        <Card className="p-5 space-y-2 wrap-anywhere">
          <h2
            role={duplicate ? "alert" : "status"}
            className="text-xl font-semibold"
          >
            {duplicate ? "Importación duplicada" : "Ingreso registrado"}
          </h2>
          <p>
            {duplicate
              ? "Este archivo ya se importó con la misma referencia. No se sumaron cantidades de nuevo."
              : "Los materiales se sumaron a la bodega principal."}
          </p>
          <p className="font-medium">
            {text.trim()} · {file.fileName}
          </p>
          <p className="text-sm text-foreground-muted">
            Clave de importación · {progress.importId}
          </p>
        </Card>
        <Summary
          items={[
            ["Filas aplicadas", progress.appliedRows],
            ["Filas omitidas", omitted],
            ["Lotes aplicados", progress.completed],
            ["Lotes pendientes", 0],
          ]}
        />
        <div className="flex flex-wrap gap-3">
          <Link
            href="/inventory"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
          >
            Ver bodega principal
          </Link>
          <Button
            variant="outline"
            onClick={() => {
              clear();
              setText("");
            }}
          >
            Otro ingreso
          </Button>
        </div>
        {!duplicate && <Problems errors={file.errors} />}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Material recibido</h2>
          <Button
            variant="outline"
            onClick={() => downloadTemplate("stock_in")}
          >
            Descargar plantilla
          </Button>
        </div>
        <p className="text-sm text-foreground-muted">
          Incluye código y cantidad en la primera hoja. Usa una fila por
          material. Las notas solo se muestran en la vista previa.
        </p>
        <Input
          name="reference"
          label="Referencia"
          placeholder="Remisión 1234"
          required
          maxLength={200}
          value={text}
          disabled={saving || locked}
          onChange={(e) => setText(e.target.value)}
          hint="Se guarda con cada movimiento junto con la clave de importación."
        />
        <label className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            aria-label="Seleccionar archivo"
            accept=".xlsx,.xls,.csv"
            disabled={!pickerReady || reading || saving}
            className="peer sr-only"
            onChange={(e) => {
              const input = e.target.files?.[0];
              e.target.value = "";
              if (input) void select(input);
            }}
          />
          <span className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-surface-muted px-4 text-sm font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-disabled:opacity-60">
            {file ? "Cambiar archivo" : "Seleccionar archivo"}
          </span>
          <span className="text-sm text-foreground-muted wrap-anywhere">
            {file?.fileName ?? "Excel o CSV · Máximo 5000 filas"}
          </span>
        </label>
      </Card>
      {reading && <p role="status">Comprobando el archivo y los materiales…</p>}
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
      {file && (
        <>
          <Summary
            items={[
              ["Filas válidas", file.totals.length],
              ["Filas omitidas", file.errors.length],
              ["Lotes", count],
              ["Aplicados", completed],
            ]}
          />
          <Card className="p-4 space-y-3">
            <p className="text-sm">
              {file.errors.length === 1
                ? "Se omitirá 1 fila con errores."
                : "Se omitirán " + file.errors.length + " filas con errores."}
            </p>
            {progress?.outcome === "previous" && !error && (
              <p role="alert">
                Ya se aplicó una parte de esta importación. Puedes continuar
                desde el siguiente lote.
              </p>
            )}
            {progress?.outcome === "changed" && (
              <p role="alert">
                El archivo ya se importó parcialmente y ahora las filas válidas
                son distintas. Revisa los materiales antes de continuar con la
                referencia original.
              </p>
            )}
            {locked && (
              <p className="text-sm" role="status">
                {uncertain ? "Último avance confirmado. " : null}
                {describeBatches(completed, progress?.total ?? count)}
              </p>
            )}
            {saving && (
              <>
                <p role="status">
                  Procesando lote {Math.min(completed + 1, count)} de {count}…
                </p>
                <progress
                  aria-label="Lotes aplicados"
                  className="w-full accent-primary"
                  value={completed}
                  max={count}
                />
              </>
            )}
            <Button
              className="w-full sm:w-auto"
              disabled={
                !count || !reference.success || progress?.outcome === "changed"
              }
              loading={saving}
              loadingText="Importando…"
              onClick={submit}
            >
              {locked ? "Continuar importación" : "Importar"}
            </Button>
          </Card>
          <StockPreview key={file.importId} file={file} />
        </>
      )}
    </div>
  );
}
