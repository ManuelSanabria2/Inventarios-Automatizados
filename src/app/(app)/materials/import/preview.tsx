"use client";

import { useState } from "react";
import { Badge, ResponsiveList } from "@/components/ui";
import type { CatalogRow } from "@/lib/domain/excel";
import type { ImportProblem } from "@/lib/domain/excel/catalog-import";

import { Problems } from "@/components/domain/import-summary";
export function Preview({
  rows,
  errors,
  total,
}: {
  rows: CatalogRow[];
  errors: ImportProblem[];
  total: number;
}) {
  const [onlyErrors, setOnlyErrors] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Vista previa</h2>
        {errors.length > 0 && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={onlyErrors}
              onChange={(e) => setOnlyErrors(e.target.checked)}
            />
            Solo errores
          </label>
        )}
      </div>
      <Problems errors={errors} />
      {!onlyErrors && rows.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-foreground-muted">
            Mostrando {Math.min(rows.length, 10)} de {total} filas válidas.
          </p>
          <ResponsiveList
            items={rows.slice(0, 10)}
            getKey={(r) => String(r.rowNumber)}
            columns={[
              { id: "row", header: "Fila", cell: (r) => r.rowNumber },
              { id: "code", header: "Código", cell: (r) => r.code },
              {
                id: "name",
                header: "Material",
                primary: true,
                cell: (r) => r.name,
              },
              { id: "unit", header: "Unidad", cell: (r) => r.unit },
              {
                id: "category",
                header: "Categoría",
                cell: (r) => r.category ?? "—",
              },
              {
                id: "stock",
                header: "Mínimo",
                cell: (r) => r.minStock?.toLocaleString("es-CO") ?? "—",
              },
              {
                id: "aliases",
                header: "Alias",
                cell: (r) => r.aliases.join("; ") || "—",
              },
              {
                id: "action",
                header: "Acción",
                cell: (r) => (
                  <Badge variant={r.action === "create" ? "ok" : "neutral"}>
                    {r.action === "create" ? "Crear" : "Actualizar"}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      )}
    </>
  );
}
