"use client";
import { useRef, useState } from "react";
import {
  Badge,
  Button,
  Combobox,
  NumberInput,
  type ComboboxOption,
} from "@/components/ui";
import {
  amountError,
  previewRule,
  type CatalogMaterial,
  type RuleInput,
} from "@/lib/domain/rule-form";
import { formatQuantity } from "@/lib/domain/materials";
import { amountSchema } from "@/lib/domain/transfers";

type Props = {
  rule: RuleInput | null;
  firstId?: string;
  materials: ReadonlyMap<string, CatalogMaterial>;
  options: ComboboxOption[];
};

export function RulePreview({ rule, firstId, materials, options }: Props) {
  const nextKey = useRef(1);
  const [rows, setRows] = useState([{ key: 0, id: firstId ?? "", value: "1" }]);
  function add(id = "", value = "1") {
    const key = nextKey.current++;
    setRows((old) => [...old, { key, id, value }]);
  }
  function update(key: number, patch: { id?: string; value?: string }) {
    setRows((old) =>
      old.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }
  const { complete, applies, violation } = previewRule(rule, rows, materials);

  return (
    <section className="space-y-3 border-t border-border-subtle pt-4">
      <h2 className="font-semibold">Prueba con una hoja de ejemplo</h2>
      <p className="text-sm text-foreground-muted">
        Cambia las cantidades para ver el resultado. La prueba no guarda la hoja
        ni mueve inventario.
      </p>
      {rows.map((row, index) => (
        <div
          key={row.key}
          className="space-y-2 rounded-xl bg-surface-muted p-3"
        >
          <Combobox
            label={"Material " + (index + 1)}
            options={options}
            value={row.id}
            onChange={(id) => update(row.key, { id })}
            placeholder="Elige un material"
            searchPlaceholder="Buscar nombre o código"
          />
          <div className="flex items-end gap-2">
            <NumberInput
              wrapperClassName="min-w-0"
              label="Cantidad"
              value={row.value}
              unit={materials.get(row.id)?.unit}
              onChange={(e) => update(row.key, { value: e.target.value })}
              error={
                amountSchema.safeParse(row.value).success
                  ? undefined
                  : amountError
              }
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={"Quitar material " + (index + 1)}
              onClick={() =>
                setRows((old) => old.filter((r) => row.key !== r.key))
              }
            >
              Quitar
            </Button>
          </div>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => add()}>
        + Agregar material
      </Button>
      <div aria-live="polite" className="space-y-2 text-sm">
        {rule &&
          (!complete ? (
            <p>Completa el material y la cantidad de cada fila.</p>
          ) : !applies ? (
            <Badge variant="neutral">La regla no se activa en esta hoja</Badge>
          ) : !violation ? (
            <Badge variant="ok">La hoja cumple la regla</Badge>
          ) : (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Badge variant={violation.severity}>
                {violation.severity === "error" ? "Error" : "Advertencia"}
              </Badge>
              <p className="font-medium wrap-anywhere">{violation.message}</p>
              <dl className="grid grid-cols-3 gap-1 border-t border-border-subtle pt-2 tabular-nums">
                {(
                  [
                    ["Se exige", violation.requiredQuantity],
                    ["En hoja", violation.presentQuantity],
                    ["Falta", violation.missingQuantity],
                  ] as const
                ).map(([label, amount]) => (
                  <div key={label} className="wrap-anywhere">
                    <dt className="text-xs text-foreground-muted">{label}</dt>
                    <dd className="font-semibold">
                      {formatQuantity(amount)} {violation.unit}
                    </dd>
                  </div>
                ))}
              </dl>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  add(
                    violation.requiredMaterialId,
                    String(violation.missingQuantity).replace(".", ",")
                  )
                }
              >
                Agregar faltante
              </Button>
            </div>
          ))}
      </div>
    </section>
  );
}
