"use client";
import { useState } from "react";
import { Button, ResponsiveList } from "@/components/ui";
import { Problems } from "@/components/domain/import-summary";
import { formatQuantity } from "@/lib/domain/materials";
import type { StockFile } from "./inspect";

export function StockPreview({ file }: { file: StockFile }) {
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [limit, setLimit] = useState(10);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Totales por material</h2>
        {file.errors.length > 0 && (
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
      <Problems errors={file.errors} />
      {!onlyErrors && file.totals.length > 0 && (
        <>
          <ResponsiveList
            items={file.totals.slice(0, limit)}
            getKey={(r) => r.code}
            columns={[
              { id: "line", header: "Fila", cell: (r) => r.rowNumber },
              { id: "code", header: "Código", cell: (r) => r.code },
              {
                id: "material",
                header: "Material",
                primary: true,
                cell: (r) => r.name,
              },
              {
                id: "quantity",
                header: "Total a ingresar",
                align: "right",
                cell: (r) => (
                  <strong>
                    {formatQuantity(r.quantity)} {r.unit}
                  </strong>
                ),
              },
              {
                id: "note",
                header: "Nota del archivo",
                cell: (r) => r.note ?? "—",
              },
            ]}
          />
          {file.totals.length > limit && (
            <Button variant="outline" onClick={() => setLimit(limit + 50)}>
              Ver más materiales
            </Button>
          )}
        </>
      )}
    </>
  );
}
