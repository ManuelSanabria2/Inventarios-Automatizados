"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";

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
