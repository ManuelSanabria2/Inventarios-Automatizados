"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Combobox,
  EmptyState,
  NumberInput,
  Select,
  Textarea,
  type ComboboxOption,
} from "@/components/ui";
import { formatQuantity } from "@/lib/domain/materials";
import { adjustmentSchema, signed, type Preview } from "@/lib/domain/inventory";
import { previewAdjustment, adjustStock } from "./actions";

export function AdjustForm({
  warehouses,
  materials,
}: {
  warehouses: ComboboxOption[];
  materials: ComboboxOption[];
}) {
  const [warehouseId, setWarehouse] = useState("");
  const [materialId, setMaterial] = useState("");
  const [direction, setDirection] = useState("add");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [summary, setSummary] = useState<Preview>();
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const input = { warehouseId, materialId, direction, quantity, reason };
  const parsed = adjustmentSchema.safeParse(input);
  const link =
    "inline-flex min-h-11 items-center justify-center font-medium text-primary";
  const invalidReason = Array.from(reason.trim()).length < 5;
  if (!materials.length)
    return (
      <EmptyState
        title="Sin materiales activos"
        action={
          <Link className={link} href="/materials">
            Ver catálogo
          </Link>
        }
      />
    );

  async function submit() {
    if (
      !parsed.success ||
      lock.current ||
      done ||
      (summary && summary.after < 0)
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = summary
        ? await adjustStock({
            ...input,
            expected: summary.before,
            confirmed: true,
          })
        : await previewAdjustment(input);
      if (!result.ok) {
        setError(result.error.message);
        if (
          result.error.code === "BALANCE_CHANGED" ||
          result.error.code === "INSUFFICIENT_STOCK"
        )
          setSummary(undefined);
        return;
      }
      if (summary) setDone(true);
      setSummary(result.data);
      window.scrollTo(0, 0);
    } catch {
      setError(
        "No se pudo comprobar el resultado. Consulta los movimientos antes de reintentar."
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {summary && parsed.success ? (
        <Card className="space-y-4 p-5 wrap-anywhere">
          <h2 role="status" className="text-lg font-semibold">
            {done ? "Ajuste registrado" : "Revisa el ajuste"}
          </h2>
          <div>
            <p className="text-sm text-foreground-muted">{summary.warehouse}</p>
            <p className="font-semibold">
              {summary.code} · {summary.name}
            </p>
          </div>
          <dl className="space-y-3 border-y border-border-subtle py-4">
            {(
              [
                ["Saldo anterior", formatQuantity(summary.before)],
                [
                  "Ajuste",
                  signed(
                    direction === "add"
                      ? parsed.data.quantity
                      : -parsed.data.quantity
                  ),
                ],
                ["Saldo final", formatQuantity(summary.after)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums">
                  {value} {summary.unit}
                </dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="text-sm text-foreground-muted">Motivo</p>
            <p>{parsed.data.reason}</p>
          </div>
          {summary.after < 0 ? (
            <p role="alert" className="text-error">
              <Badge variant="error">Saldo negativo</Badge> El ajuste dejaría un
              saldo negativo. Cambia la cantidad.
            </p>
          ) : (
            !done && (
              <p className="text-sm text-foreground-muted">
                Al confirmar quedará un movimiento permanente con tu nombre y el
                motivo.
              </p>
            )
          )}
        </Card>
      ) : (
        <Card className="space-y-4 p-4">
          <p className="text-sm text-foreground-muted">
            Corrige una diferencia entre el conteo físico y el inventario
            registrado.
          </p>
          <Combobox
            required
            disabled={busy}
            label="Bodega"
            options={warehouses}
            placeholder="Selecciona una bodega"
            value={warehouseId}
            onChange={setWarehouse}
            searchPlaceholder="Buscar bodega"
          />
          <Combobox
            required
            disabled={busy}
            label="Material"
            options={materials}
            placeholder="Selecciona un material"
            value={materialId}
            onChange={setMaterial}
            searchPlaceholder="Buscar código o nombre"
          />
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <Select
              label="Operación"
              disabled={busy}
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              options={[
                { value: "add", label: "Sumar" },
                { value: "subtract", label: "Restar" },
              ]}
            />
            <NumberInput
              wrapperClassName="min-w-0"
              className="min-w-0"
              label="Cantidad"
              required
              disabled={busy}
              unit={materials.find((m) => m.value === materialId)?.hint}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              error={
                quantity &&
                !parsed.success &&
                parsed.error.issues.some((i) => i.path[0] === "quantity")
                  ? "Usa una cantidad positiva con máximo tres decimales."
                  : undefined
              }
            />
          </div>
          <Textarea
            label="Motivo"
            required
            disabled={busy}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej. Tubo dañado durante el transporte"
            hint="Escribe al menos 5 caracteres."
            error={
              reason && invalidReason
                ? "El motivo debe tener al menos 5 caracteres."
                : undefined
            }
          />
        </Card>
      )}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {done ? (
          <Link className={link} href="/inventory">
            Ver inventario
          </Link>
        ) : (
          <>
            {summary && (
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => {
                  setSummary(undefined);
                  setError("");
                }}
              >
                Editar
              </Button>
            )}
            <Button
              loading={busy}
              loadingText={summary ? "Registrando…" : "Consultando…"}
              disabled={!parsed.success || (!!summary && summary.after < 0)}
              onClick={submit}
            >
              {summary ? "Confirmar ajuste" : "Revisar ajuste"}
            </Button>
          </>
        )}
      </div>
      <Link
        href={
          "/inventory/movements" +
          (done ? "?type=adjustment&material=" + materialId : "")
        }
        className={link}
      >
        {done ? "Ver ajuste en el historial" : "Ver movimientos"}
      </Link>
    </div>
  );
}
