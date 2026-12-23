"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, ConfirmDialog, Input } from "@/components/ui";
import { CheckCircleIcon, ChevronDownIcon } from "@/components/ui/icons";
import {
  TechnicianSelect,
  InstallationSelect,
} from "@/components/domain/team-selects";
import type { Technician, Installation } from "@/lib/domain/team";
import {
  canSubmit,
  draftLine,
  reviewSignature,
  validationLine,
  type Draft,
  type EditLine,
  type ReviewHeader,
} from "@/lib/domain/review";
import { validateSheet, type LineFlag } from "@/lib/domain/validations";
import { Reupload } from "../../reupload";
import { statusLabel, qualityHint, noItems, illegible } from "../../status";
import {
  LineCard,
  Notice,
  type Inputs,
  type Review,
  type Material,
} from "./line-card";
import { Viewer } from "./viewer";
import { confirmSheet } from "../actions";
import { reviewInputs, saveReview } from "./actions";
import { useDraft } from "./use-draft";

type Props = {
  review: Review;
  url: string | null;
  technicians: Technician[];
  installations: Installation[];
  catalog: Material[];
  inputs: Pick<Inputs, "balances" | "existingSheets">;
};
const tabs = ["Todas", "Con alertas", "Sin resolver"] as const;
function count(n: number, singular: string, plural: string) {
  return n + " " + (n === 1 ? singular : plural);
}

export function ReviewEditor({
  review,
  url,
  technicians,
  installations,
  catalog,
  inputs,
}: Props) {
  const { sheet } = review;
  const hint = qualityHint(sheet.quality_notes);
  const unclear =
    review.lines.length > 0 &&
    review.lines.every((l) => l.legibility === "illegible");
  const locked = sheet.status !== "ready_for_review";
  const form = useDraft(
    sheet.id,
    {
      technician_id: sheet.technician_id,
      installation_id: sheet.installation_id,
      sheet_date: sheet.sheet_date,
      lines: review.lines.map(draftLine),
    },
    sheet.review_version
  );
  const { draft, status, version, reassigned } = form;
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const node = root.current;
    if (!viewport || !node) return;
    // El teclado móvil puede reducir solo el área visible y dejar intacto 100dvh.
    function resize() {
      if (!viewport || !node) return;
      const compact =
        viewport.scale === 1 && viewport.width < 768 && viewport.height < 540;
      node.style.height = compact ? viewport.height + "px" : "";
      node.toggleAttribute(
        "data-compact",
        compact && document.activeElement instanceof HTMLInputElement
      );
      if (compact && document.activeElement instanceof HTMLInputElement)
        document.activeElement.scrollIntoView({ block: "nearest" });
    }
    resize();
    viewport.addEventListener("resize", resize);
    node.addEventListener("focusin", resize);
    node.addEventListener("focusout", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      node.removeEventListener("focusin", resize);
      node.removeEventListener("focusout", resize);
    };
  }, []);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Todas");
  const [context, setContext] = useState(inputs);
  const [refresh, setRefresh] = useState<"ok" | "loading" | "failed">("ok");
  const serial = useRef(0);
  const [ack, setAck] = useState(false);
  const [forceNegative, setForceNegative] = useState(false);
  function resetAcknowledgement() {
    setAck(false);
    setForceNegative(false);
  }
  const [dialog, setDialog] = useState<"discard" | "confirm" | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<{
    error: string;
    conflict: boolean;
  } | null>(null);
  const tech =
    technicians.find((t) => t.id === draft.technician_id) ?? review.technician;
  const site = draft.installation_id
    ? (installations.find((i) => i.id === draft.installation_id) ??
      review.installation)
    : null;
  const { materials, active, options, limits } = useMemo(
    () => ({
      materials: new Map(catalog.map((m) => [m.id, m])),
      active: new Set(catalog.filter((m) => m.is_active).map((m) => m.id)),
      options: catalog
        .filter((m) => m.is_active)
        .map((m) => ({
          value: m.id,
          label: m.code + " · " + m.name,
          hint: m.unit,
        })),
      limits: new Map(catalog.map((m) => [m.id, m.limit])),
    }),
    [catalog]
  );
  const lines = useMemo(
    () =>
      draft.lines.map((line, i) =>
        validationLine(
          line,
          review.lines[i],
          review.lines[i]?.line_no ??
            (review.lines.at(-1)?.line_no ?? 0) + i - review.lines.length + 1,
          reassigned.has(line.id)
        )
      ),
    [draft.lines, review.lines, reassigned]
  );
  const result = useMemo(
    () =>
      validateSheet({
        sheet: { ...sheet, sheet_date: draft.sheet_date },
        header: sheet.header_extracted,
        technician: tech,
        installation: site,
        lines,
        materialsById: materials,
        settings: review.settings,
        rules: review.rules,
        balances: new Map(Object.entries(context.balances)),
        history: new Map(),
        historicalLimits: limits,
        existingSheets: context.existingSheets,
      }),
    [
      sheet,
      draft.sheet_date,
      tech,
      site,
      lines,
      materials,
      review.settings,
      review.rules,
      context,
      limits,
    ]
  );
  const flags = new Map<string, LineFlag[]>();
  if (!locked)
    for (const flag of result.lineFlags) {
      const list = flags.get(flag.lineId) ?? [];
      list.push(flag);
      flags.set(flag.lineId, list);
    }
  const included = lines.filter((l) => l.status !== "removed");
  const visible = draft.lines
    .map((line, i) => ({ line, i }))
    .filter(
      ({ line }) =>
        tab === "Todas" ||
        (!line.removed &&
          (tab === "Con alertas"
            ? flags.has(line.id)
            : !line.material_id || !active.has(line.material_id)))
    );
  const valid = canSubmit(lines, active);
  const exceeds = result.lineFlags.some(
    (f) => f.code === "EXCEEDS_TECHNICIAN_STOCK"
  );
  const saved = status === "saved";
  const disabled =
    !saved ||
    busy ||
    refresh !== "ok" ||
    !valid ||
    !!issue?.conflict ||
    (result.requiresAcknowledgement && !ack) ||
    (exceeds && !forceNegative);
  function update(next: Draft) {
    resetAcknowledgement();
    if (!issue?.conflict) setIssue(null);
    form.change(next);
  }
  async function refreshInputs(header: ReviewHeader) {
    const current = ++serial.current;
    setRefresh("loading");
    try {
      const response = await reviewInputs({
        id: sheet.id,
        header,
        catalog: false,
      });
      if (serial.current !== current) return;
      if (!response.ok) throw new Error();
      resetAcknowledgement();
      setContext(response);
      setRefresh("ok");
    } catch {
      if (serial.current === current) setRefresh("failed");
    }
  }
  function editHeader(patch: Partial<ReviewHeader>) {
    const next = { ...draft, ...patch };
    update(next);
    void refreshInputs({
      technician_id: next.technician_id,
      installation_id: next.installation_id,
      sheet_date: next.sheet_date,
    });
  }
  function add(material?: Material, quantity?: number) {
    const id = crypto.randomUUID();
    const line: EditLine = {
      id,
      material_id: material?.id ?? null,
      amount: quantity === undefined ? "" : String(quantity).replace(".", ","),
      unit: material?.unit ?? null,
      removed: false,
      reviewed: false,
    };
    setTab("Todas");
    update({ ...draft, lines: [...draft.lines, line] });
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ block: "start" })
    );
  }
  function edit(i: number, patch: Partial<EditLine>) {
    update({
      ...draft,
      lines: draft.lines.map((l, index) =>
        index === i ? { ...l, ...patch } : l
      ),
    });
  }
  async function finish() {
    if (
      busy ||
      !saved ||
      locked ||
      !dialog ||
      (dialog === "confirm" && disabled)
    )
      return;
    setBusy(true);
    setIssue(null);
    try {
      const response =
        dialog === "discard"
          ? await saveReview({
              id: sheet.id,
              version,
              request: crypto.randomUUID(),
              mode: "discard",
            })
          : await confirmSheet(sheet.id, {
              version,
              acknowledgedErrors: ack,
              forceNegative,
              signature: reviewSignature(result),
            });
      if (!response.ok) {
        if ("code" in response && response.code === "SHEET_ALREADY_CONFIRMED") {
          window.location.replace("/sheets/" + sheet.id + "?already=1");
          return;
        }
        setIssue(response);
        resetAcknowledgement();
      } else {
        window.location.replace("/sheets/" + sheet.id);
        return;
      }
    } catch {
      setIssue({
        error: "No se recibió respuesta. Comprueba el estado de la hoja.",
        conflict: true,
      });
    }
    setDialog(null);
    setBusy(false);
  }
  const problem =
    status === "failed" || status === "conflict"
      ? { error: form.error, conflict: status === "conflict" }
      : issue;
  const header = sheet.header_extracted;
  const subtitle = [
    tech.full_name,
    site?.code ?? "Sin instalación",
    draft.sheet_date?.split("-").reverse().join("/") ?? "Sin fecha",
  ].join(" · ");
  const { errors, warnings } = result.summary;
  return (
    <main
      ref={root}
      className="group/editor flex h-dvh min-w-0 flex-col overflow-hidden bg-background text-foreground"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)] md:px-6">
        <Link
          href="/sheets"
          aria-disabled={!saved}
          onClick={(e) => {
            if (!saved) {
              e.preventDefault();
              void form.retry();
            }
          }}
          className="inline-flex min-h-12 items-center gap-1 text-sm font-medium text-primary"
        >
          <ChevronDownIcon className="size-4 rotate-90" />
          Hojas
        </Link>
        <h1 className="min-w-0 truncate font-semibold">
          {locked ? "Detalle de hoja" : "Revisar hoja"}
        </h1>
        {locked ? (
          <Badge>{statusLabel(sheet.status, null)}</Badge>
        ) : (
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="inline-flex shrink-0 items-center gap-1 text-xs text-foreground-muted"
          >
            {saved ? (
              <>
                <CheckCircleIcon className="size-4 text-success" />
                Guardado
              </>
            ) : status === "saving" ? (
              "Guardando…"
            ) : (
              "Sin guardar"
            )}
          </span>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Viewer
          id={sheet.id}
          url={url}
          pdf={sheet.mime_type === "application/pdf"}
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col md:w-[50%] md:max-w-2xl md:flex-none md:border-l md:border-border">
          <section
            aria-label="Revisión"
            inert={busy || problem?.conflict}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pt-3 px-3 py-3 md:p-5"
          >
            <div className="mx-auto max-w-2xl space-y-3 pb-6">
              {locked && (
                <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
                  Solo lectura · {sheet.original_filename}
                </p>
              )}
              {!locked && (hint || unclear || !draft.lines.length) && (
                <div
                  role="status"
                  className="space-y-1 rounded-xl bg-warning-bg p-3 text-sm text-warning-fg"
                >
                  {hint && <p>{hint}</p>}
                  {unclear && <p>{illegible}</p>}
                  {!draft.lines.length && <p>{noItems}</p>}
                </div>
              )}
              <details className="group rounded-xl border border-border-subtle bg-surface">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold wrap-anywhere">
                      {subtitle}
                    </span>
                    <span className="text-xs font-medium text-primary">
                      {locked
                        ? "Ver encabezado"
                        : "Editar encabezado y comparar"}
                    </span>
                  </span>
                  <ChevronDownIcon className="size-5 shrink-0 text-foreground-muted group-open:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-border-subtle p-3">
                  {!locked ? (
                    <>
                      <TechnicianSelect
                        inline
                        technicians={technicians}
                        value={draft.technician_id}
                        clearable={false}
                        required
                        onChange={(technician_id) =>
                          editHeader({ technician_id })
                        }
                      />
                      <InstallationSelect
                        inline
                        installations={installations}
                        value={draft.installation_id ?? ""}
                        onChange={(id) =>
                          editHeader({ installation_id: id || null })
                        }
                        placeholder="Sin instalación"
                      />
                      <Input
                        label="Fecha de la hoja"
                        type="date"
                        value={draft.sheet_date ?? ""}
                        onChange={(e) =>
                          editHeader({ sheet_date: e.target.value || null })
                        }
                      />
                    </>
                  ) : (
                    <p>{site?.name ?? "Sin instalación"}</p>
                  )}
                  <div className="rounded-lg bg-surface-muted p-3 text-sm wrap-anywhere">
                    <p className="mb-1 font-semibold">
                      Encabezado leído por la IA
                    </p>
                    <p>Técnico · {header?.technician_name || "Sin lectura"}</p>
                    <p>
                      Instalación ·{" "}
                      {header?.installation_reference || "Sin lectura"}
                    </p>
                    <p>Fecha · {header?.date_text || "Sin lectura"}</p>
                    {header?.notes && <p>{header.notes}</p>}
                  </div>
                </div>
              </details>
              {!locked && result.sheetAlerts.length > 0 && (
                <section aria-label="Alertas de la hoja" className="space-y-2">
                  {result.sheetAlerts.map((a) => {
                    const rule =
                      a.code === "RULE_MISSING_DEPENDENCY" ? a.details : null;
                    const item = rule
                      ? materials.get(rule.requiredMaterialId)
                      : null;
                    return (
                      <div
                        key={rule?.ruleId ?? a.code}
                        className="space-y-1 wrap-anywhere"
                      >
                        <Notice severity={a.severity} message={a.message} />
                        {rule && item && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!item.is_active}
                            className="w-full"
                            onClick={() => add(item, rule.missingQuantity)}
                          >
                            Agregar {item.name} ·{" "}
                            {String(rule.missingQuantity).replace(".", ",")}{" "}
                            {item.unit}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">Líneas de consumo</h2>
                {!locked && (
                  <Button variant="outline" size="sm" onClick={() => add()}>
                    + Agregar línea
                  </Button>
                )}
              </div>
              {!locked && (
                <nav
                  className="grid grid-cols-3 rounded-xl bg-surface-muted p-1"
                  aria-label="Filtrar líneas"
                >
                  {tabs.map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => setTab(t)}
                      className="min-h-11 rounded-lg text-sm font-medium text-foreground-muted aria-pressed:bg-surface aria-pressed:text-primary aria-pressed:shadow-sm"
                    >
                      {t}
                    </button>
                  ))}
                </nav>
              )}
              {visible.map(({ line, i }) => (
                <div id={line.id} key={line.id}>
                  <LineCard
                    line={line}
                    number={lines[i]!.line_no}
                    original={review.lines[i]}
                    flags={flags.get(line.id) ?? []}
                    options={options}
                    materials={materials}
                    locked={locked}
                    change={(patch) => edit(i, patch)}
                  />
                </div>
              ))}
              {!visible.length && (
                <p className="py-5 text-center text-sm text-foreground-muted">
                  {tab === "Todas"
                    ? "La hoja no tiene líneas."
                    : "No hay líneas con este filtro."}
                </p>
              )}
              {!locked && (
                <Reupload
                  id={sheet.id}
                  version={version}
                  disabled={!saved || busy}
                />
              )}
              {!locked && (
                <div className="flex flex-wrap justify-between gap-2">
                  <button
                    className="min-h-11 px-2 text-sm font-medium text-error disabled:opacity-50"
                    disabled={!saved || !!issue?.conflict}
                    onClick={() => setDialog("discard")}
                  >
                    Descartar hoja
                  </button>
                  {visible.length > 1 && (
                    <Button size="sm" variant="secondary" onClick={() => add()}>
                      + Agregar línea
                    </Button>
                  )}
                </div>
              )}
            </div>
          </section>
          {!locked && (
            <footer className="max-h-[50%] shrink-0 overflow-y-auto space-y-1.5 border-t border-border bg-surface px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 md:px-5">
              {problem && (
                <div
                  role="alert"
                  className="flex items-center gap-2 text-sm text-error"
                >
                  <p className="flex-1">{problem.error}</p>
                  {problem.conflict ? (
                    <button
                      className="min-h-11 font-semibold"
                      onClick={() => window.location.reload()}
                    >
                      Recargar
                    </button>
                  ) : (
                    <button
                      className="min-h-11 font-semibold"
                      onClick={() =>
                        issue ? setIssue(null) : void form.retry()
                      }
                    >
                      {issue ? "Cerrar" : "Reintentar"}
                    </button>
                  )}
                </div>
              )}
              {refresh !== "ok" && (
                <div role="status" className="text-sm">
                  {refresh === "loading" ? (
                    "Actualizando saldos…"
                  ) : (
                    <button
                      className="min-h-11 text-error"
                      onClick={() => void refreshInputs(draft)}
                    >
                      No se pudo actualizar · Reintentar
                    </button>
                  )}
                </div>
              )}
              <div
                aria-live="polite"
                className="flex items-center justify-between gap-1 text-xs font-medium tabular-nums sm:text-sm"
              >
                <span>{count(included.length, "línea", "líneas")}</span>
                <span
                  className={errors ? "text-error" : "text-foreground-muted"}
                >
                  {count(errors, "error", "errores")}
                </span>
                <span
                  className={
                    warnings ? "text-warning" : "text-foreground-muted"
                  }
                >
                  {count(warnings, "advertencia", "advertencias")}
                </span>
              </div>
              {result.requiresAcknowledgement && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={ack}
                    onChange={(e) => {
                      setAck(e.target.checked);
                      if (!e.target.checked) setForceNegative(false);
                    }}
                  />
                  Entiendo y quiero confirmar de todos modos
                </label>
              )}
              {exceeds && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-error">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-error"
                    checked={forceNegative}
                    disabled={!ack}
                    onChange={(e) => setForceNegative(e.target.checked)}
                  />
                  Autorizo dejar saldo negativo en la bodega del técnico
                </label>
              )}
              <Button
                className="w-full"
                disabled={disabled}
                onClick={() => setDialog("confirm")}
              >
                Confirmar consumo
              </Button>
            </footer>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        loading={busy}
        onConfirm={finish}
        title={
          dialog === "discard"
            ? "¿Descartar esta hoja?"
            : "¿Confirmar el consumo?"
        }
        description={
          dialog === "discard"
            ? "La hoja quedará en solo lectura. No se descontarán materiales."
            : "Se descontará el material de " +
              count(included.length, "línea", "líneas") +
              " de la bodega de " +
              tech.full_name +
              "." +
              (exceeds
                ? " La bodega del técnico quedará con saldo negativo."
                : "") +
              (errors
                ? " Has reconocido " + count(errors, "error", "errores") + "."
                : "")
        }
        confirmLabel={dialog === "discard" ? "Sí, descartar" : "Sí, confirmar"}
        variant={dialog === "discard" || exceeds ? "danger" : "primary"}
      />
    </main>
  );
}
