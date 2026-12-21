"use client";

import { useState } from "react";
import { Badge, Button, Card, ResponsiveList } from "@/components/ui";
import type { CatalogRow } from "@/lib/domain/excel";
import type { ImportProblem } from "@/lib/domain/excel/catalog-import";

export function Summary({ items }: { items: [string, number][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([title, value]) => (
        <Card key={title} className="p-4">
          <dt className="text-sm text-foreground-muted">{title}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function Problems({ errors }: { errors: ImportProblem[] }) {
  const [limit, setLimit] = useState(15);
  if (!errors.length) return null;
  return (
    <Card className="p-4">
      <h3 className="font-semibold text-error">
        Filas con errores ({errors.length})
      </h3>
      <ul className="mt-2 divide-y divide-border-subtle text-sm">
        {errors.slice(0, limit).map((problem, index) => (
          <li key={index} className="py-3 wrap-anywhere">
            <strong>Fila {problem.rowNumber}</strong> · {problem.message}
          </li>
        ))}
      </ul>
      {limit < errors.length && (
        <Button variant="outline" onClick={() => setLimit(limit + 25)}>
          Ver más errores
        </Button>
      )}
    </Card>
  );
}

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
