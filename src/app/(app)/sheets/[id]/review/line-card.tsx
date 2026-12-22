"use client";
import {
  Badge,
  Button,
  Card,
  Combobox,
  Input,
  NumberInput,
  type ComboboxOption,
} from "@/components/ui";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XCircleIcon,
} from "@/components/ui/icons";
import type { LineFlag } from "@/lib/domain/validations";
import type { EditLine } from "@/lib/domain/review";
import type { getSheetReview } from "../actions";
import type { reviewInputs } from "./actions";

export type Review = Extract<
  Awaited<ReturnType<typeof getSheetReview>>,
  { ok: true }
>["data"];
export type Inputs = Extract<
  Awaited<ReturnType<typeof reviewInputs>>,
  { ok: true }
>;
export type Material = Inputs["materials"][number];
export function Notice({
  severity,
  message,
}: {
  severity: "error" | "warning";
  message: string;
}) {
  const error = severity === "error";
  const Icon = error ? XCircleIcon : ExclamationTriangleIcon;
  return (
    <div
      className={
        "flex gap-2 rounded-lg px-3 py-2 text-sm leading-5 " +
        (error ? "bg-error-bg text-error-fg" : "bg-warning-bg text-warning-fg")
      }
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <p>
        <span className="font-semibold">{error ? "Error. " : "Aviso. "}</span>
        {message}
      </p>
    </div>
  );
}

type Props = {
  line: EditLine;
  number: number;
  original?: Review["lines"][number];
  flags: LineFlag[];
  options: ComboboxOption[];
  materials: Map<string, Material>;
  locked: boolean;
  change: (patch: Partial<EditLine>) => void;
};
export function LineCard({
  line,
  number,
  original,
  flags,
  options,
  materials,
  locked,
  change,
}: Props) {
  const chosen = line.material_id ? materials.get(line.material_id) : null;
  function select(id: string) {
    const material = materials.get(id);
    change({
      material_id: material?.id ?? null,
      unit: material?.unit ?? null,
      reviewed: false,
    });
  }
  const candidates = (original?.candidates ?? [])
    .flatMap((c) => {
      if (
        !c ||
        typeof c !== "object" ||
        Array.isArray(c) ||
        typeof c.materialId !== "string"
      )
        return [];
      const m = materials.get(c.materialId);
      return m?.is_active ? [m] : [];
    })
    .slice(0, 3);
  const manual =
    !original || (original.match_method === "manual" && !original.raw_text);
  return (
    <Card className="min-w-0 space-y-3 p-3.5 wrap-anywhere md:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-sm font-semibold tabular-nums">
          {number}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground-muted">
            {manual ? "Línea manual" : "Texto leído · pág. " + original.page}
          </p>
          <p
            className={
              "whitespace-pre-wrap font-medium " +
              (line.removed ? "line-through text-foreground-muted" : "")
            }
          >
            {manual
              ? (chosen?.name ?? "Nuevo material")
              : original.raw_text || "Sin descripción"}
          </p>
          {!manual && (original.raw_quantity_text || original.raw_unit) && (
            <p className="text-sm text-foreground-muted">
              Cantidad leída · {original.raw_quantity_text} {original.raw_unit}
            </p>
          )}
        </div>
        {line.removed ? (
          <Badge>Eliminada</Badge>
        ) : line.reviewed ? (
          <Badge variant="ok">Revisada</Badge>
        ) : null}
      </div>
      {!line.removed && (
        <>
          {locked ? (
            <p className="text-sm">
              {chosen ? chosen.code + " · " + chosen.name : "Sin material"} ·{" "}
              <strong>
                {line.amount || "—"} {line.unit}
              </strong>
            </p>
          ) : (
            <>
              <Combobox
                inline
                label="Material"
                options={options}
                placeholder="Elegir material"
                searchPlaceholder="Buscar código o nombre"
                value={line.material_id ?? ""}
                onChange={select}
              />
              {candidates.length > 0 && (
                <div aria-label="Candidatos" className="flex flex-wrap gap-1.5">
                  {candidates.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={line.material_id === m.id}
                      onClick={() => select(m.id)}
                      className="min-h-11 max-w-full rounded-xl border border-border px-3 py-1.5 text-left text-sm leading-tight hover:bg-surface-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                    >
                      <span className="font-mono text-xs">{m.code}</span> ·{" "}
                      {m.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-3">
                <NumberInput
                  label="Cantidad"
                  placeholder="0"
                  value={line.amount}
                  onChange={(e) =>
                    change({ amount: e.target.value, reviewed: false })
                  }
                />
                <Input
                  label="Unidad"
                  value={line.unit ?? ""}
                  onChange={(e) =>
                    change({ unit: e.target.value, reviewed: false })
                  }
                />
              </div>
              {chosen && !chosen.is_active && (
                <Notice
                  severity="error"
                  message="El material está inactivo. Elige otro del catálogo."
                />
              )}
            </>
          )}
          {flags.length > 0 && (
            <div className="space-y-1.5">
              {flags.map((flag) => (
                <Notice key={flag.code} {...flag} />
              ))}
            </div>
          )}
        </>
      )}
      {!locked && (
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border-subtle pt-2">
          {line.removed ? (
            <Button
              variant="outline"
              onClick={() => change({ removed: false })}
            >
              Restaurar línea
            </Button>
          ) : (
            <>
              <button
                className="min-h-11 px-1 text-sm font-medium text-error"
                onClick={() => change({ removed: true })}
              >
                Eliminar
              </button>
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={line.reviewed}
                onClick={() => change({ reviewed: !line.reviewed })}
              >
                <CheckCircleIcon />
                {line.reviewed ? "Quitar revisión" : "Marcar revisada"}
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
