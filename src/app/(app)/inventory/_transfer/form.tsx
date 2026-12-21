"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, Card, Input, NumberInput, EmptyState } from "@/components/ui";
import {
  TechnicianSelect,
  InstallationSelect,
} from "@/components/domain/team-selects";
import {
  searchText,
  technicianOptions,
  type Installation,
  type Technician,
} from "@/lib/domain/team";
import { formatQuantity } from "@/lib/domain/materials";
import {
  addLine,
  amountSchema,
  lineError,
  transferTotals,
  type Stock,
  type Line,
  type Mode,
} from "@/lib/domain/transfers";
import { assignMaterial, returnMaterial, loadStock } from "./actions";

type Props = {
  mode: Mode;
  technicians: Technician[];
  installations: Installation[];
  initialStock: Stock[];
};
const link =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 font-medium bg-primary text-primary-foreground";

export function TransferForm({
  mode,
  technicians,
  installations,
  initialStock,
}: Props) {
  const assigning = mode === "assign";
  const [stock, setStock] = useState(initialStock);
  const [technicianId, setTechnician] = useState("");
  const [installationId, setInstallation] = useState("");
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [phase, setPhase] = useState<"edit" | "review" | "done">("edit");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [reference, setReference] = useState("");
  const [replayed, setReplayed] = useState(false);
  const lock = useRef(false);
  const tech = technicians.find((t) => t.id === technicianId);
  const work = installations.find((i) => i.id === installationId);
  const ready =
    !!tech && lines.length > 0 && !lines.some(lineError) && !loading;
  const source = assigning ? "la bodega principal" : "la bodega del técnico";
  function focusAmount(id: string) {
    const input = document.getElementById("amount-" + id);
    input?.focus({ preventScroll: true });
    input?.scrollIntoView({ block: "center" });
  }
  const [visible, setVisible] = useState(6);
  const needle = searchText(query);
  const matches = stock.filter(
    (m) =>
      m.is_active &&
      (assigning || m.balance > 0) &&
      searchText(m.code + " " + m.name).includes(needle)
  );

  async function refresh(id: string, reset = false) {
    setError("");
    if (reset) {
      setStock([]);
      setLines([]);
      setQuery("");
      setVisible(6);
    }
    if (!assigning && !id) return;
    setLoading(true);
    try {
      const result = await loadStock(assigning ? undefined : id);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setStock(result.data);
      const balances = new Map(
        result.data
          .filter((item) => item.is_active)
          .map((item) => [item.id, item])
      );
      setLines((current) =>
        current.map((line) => ({
          ...line,
          ...balances.get(line.id),
          balance: balances.get(line.id)?.balance ?? 0,
        }))
      );
    } catch {
      setError("No se pudo consultar el saldo. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  }
  function add(item: Stock) {
    setLines((current) => addLine(current, item));
    setQuery("");
    setError("");
    requestAnimationFrame(() => focusAmount(item.id));
  }
  function review() {
    if (!ready) return;
    setError("");
    setReference(crypto.randomUUID());
    setPhase("review");
    window.scrollTo(0, 0);
  }
  async function confirm() {
    if (lock.current || !reference || phase !== "review") return;
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      const send = assigning ? assignMaterial : returnMaterial;
      const result = await send({
        technicianId,
        installationId: installationId || undefined,
        reason,
        reference,
        items: lines.map((line) => ({
          material_id: line.id,
          quantity: line.amount,
        })),
      });
      if (result.ok) {
        setReplayed(result.data.replayed);
        setPhase("done");
        window.scrollTo(0, 0);
        return;
      }
      const { code, message, shortage } = result.error;
      setError(message);
      if (code === "UNCONFIRMED" || code === "IDEMPOTENCY_CONFLICT") {
        setUncertain(true);
        return;
      }
      setUncertain(false);
      if (shortage) {
        const update = <T extends Stock>(item: T) =>
          item.id === shortage.id
            ? { ...item, balance: shortage.available }
            : item;
        setStock((current) => current.map(update));
        setLines((current) => current.map(update));
      }
      setPhase("edit");
      window.scrollTo(0, 0);
    } catch {
      setUncertain(true);
      setError(
        "Se perdió la conexión. Reintenta sin cambiar los datos para comprobar el resultado."
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  if (phase !== "edit") {
    const done = phase === "done";
    return (
      <div className="space-y-4">
        <Card className="space-y-4 p-4 sm:p-6 wrap-anywhere">
          <h2 className="text-xl font-semibold" role="status">
            {done
              ? assigning
                ? "Asignación registrada"
                : "Devolución registrada"
              : "Revisa el movimiento"}
          </h2>
          {done && replayed && (
            <p>
              Esta operación ya se había registrado. Se conservaron los
              movimientos originales.
            </p>
          )}
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-foreground-muted">Técnico</dt>
              <dd className="font-semibold">{tech?.full_name}</dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Instalación</dt>
              <dd>
                {work ? work.code + " · " + work.name : "Sin instalación"}
              </dd>
            </div>
            {reason.trim() && (
              <div>
                <dt className="text-foreground-muted">Nota</dt>
                <dd>{reason.trim()}</dd>
              </div>
            )}
          </dl>
          <ul className="divide-y divide-border-subtle border-y border-border-subtle">
            {lines.map((line) => (
              <li
                key={line.id}
                className="flex justify-between gap-3 py-3 text-sm"
              >
                <span>
                  {line.code} · {line.name}
                </span>
                <strong className="shrink-0">
                  {formatQuantity(amountSchema.parse(line.amount))} {line.unit}
                </strong>
              </li>
            ))}
          </ul>
          <p className="flex flex-wrap justify-between gap-2 font-semibold">
            <span>
              {lines.length === 1 ? "1 material" : lines.length + " materiales"}
            </span>
            <span>{transferTotals(lines)}</span>
          </p>
          {(done || uncertain) && (
            <p className="text-xs text-foreground-muted">
              Referencia · {reference}
            </p>
          )}
        </Card>
        {error && (
          <p className="text-error" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          {done ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setPhase("edit");
                  setUncertain(false);
                  setInstallation("");
                  setTechnician("");
                  setReason("");
                  setReference("");
                  void refresh("", true);
                }}
              >
                Hacer otra
              </Button>
              <Link className={link} href={"/technicians/" + technicianId}>
                Ver bodega del técnico
              </Link>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={saving || uncertain}
                onClick={() => setPhase("edit")}
              >
                Editar
              </Button>
              <Button
                loading={saving}
                loadingText="Registrando…"
                onClick={confirm}
              >
                {uncertain
                  ? "Reintentar"
                  : assigning
                    ? "Confirmar asignación"
                    : "Confirmar devolución"}
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }
  if (!technicianOptions(technicians).length)
    return (
      <EmptyState
        title="No hay técnicos disponibles"
        description="Registra o reactiva un técnico para continuar."
        action={
          <Link className={link} href="/technicians">
            Ver equipo
          </Link>
        }
      />
    );
  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <TechnicianSelect
          required
          disabled={loading}
          technicians={technicians}
          value={technicianId}
          onChange={(id) => {
            if (id === technicianId) return;
            setTechnician(id);
            setError("");
            if (!assigning) void refresh(id, true);
          }}
        />
        {tech && !tech.is_active && (
          <p role="alert" className="text-warning-fg">
            Técnico inactivo con saldo pendiente.
          </p>
        )}
        {!assigning && lines.length > 0 && (
          <p className="text-sm text-foreground-muted">
            Al cambiar de técnico se quitarán los materiales de esta lista.
          </p>
        )}
        <InstallationSelect
          installations={installations}
          value={installationId}
          onChange={setInstallation}
          placeholder="Sin instalación"
          label="Instalación (opcional)"
        />
        <Input
          label="Motivo o nota (opcional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            assigning
              ? "Ej. Entrega para el primer piso"
              : "Ej. Sobrante de obra"
          }
        />
      </Card>
      {error && (
        <p className="text-error wrap-anywhere" role="alert">
          {error}
        </p>
      )}
      {assigning || tech ? (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Materiales</h2>
            <Button
              variant="ghost"
              size="sm"
              loading={loading}
              loadingText="Consultando…"
              onClick={() => refresh(technicianId)}
            >
              Actualizar saldos
            </Button>
          </div>
          <Input
            type="search"
            label="Buscar material"
            placeholder="Código o nombre"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(6);
            }}
          />
          <p className="text-xs text-foreground-muted">
            Disponible en {source}
          </p>
          {!loading && matches.length === 0 && (
            <p className="text-sm" role="status">
              {needle
                ? "No hay coincidencias."
                : assigning
                  ? "No hay materiales activos."
                  : "Este técnico no tiene materiales activos con saldo positivo."}
            </p>
          )}
          <ul className="divide-y divide-border-subtle">
            {matches.slice(0, visible).map((item) => {
              const added = lines.some((line) => line.id === item.id);
              return (
                <li key={item.id} className="flex items-center gap-2 py-2">
                  <div className="flex-1 min-w-0 wrap-anywhere">
                    <p className="text-sm font-medium">
                      {item.code} · {item.name}
                    </p>
                    <p className="text-sm text-foreground-muted">
                      {formatQuantity(item.balance)} {item.unit}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loading || item.balance <= 0}
                    onClick={() => add(item)}
                  >
                    {added
                      ? "Editar"
                      : item.balance > 0
                        ? "Agregar"
                        : "Sin saldo"}
                  </Button>
                </li>
              );
            })}
          </ul>
          {matches.length > visible && (
            <Button variant="ghost" onClick={() => setVisible(visible + 12)}>
              Ver más materiales
            </Button>
          )}
        </Card>
      ) : (
        <p>Selecciona un técnico para consultar su bodega.</p>
      )}
      {lines.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">
            Materiales {assigning ? "a entregar" : "a devolver"}
          </h2>
          {lines.map((line) => (
            <Card key={line.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium wrap-anywhere">
                  {line.code} · {line.name}
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setError("");
                    setLines(lines.filter((l) => l.id !== line.id));
                  }}
                >
                  Quitar
                </Button>
              </div>
              <NumberInput
                id={"amount-" + line.id}
                className="scroll-my-24 min-w-0"
                label={"Cantidad de " + line.code}
                unit={line.unit}
                value={line.amount}
                hint={
                  "Disponible: " +
                  formatQuantity(line.balance) +
                  " " +
                  line.unit
                }
                error={lineError(line)}
                onChange={(e) => {
                  setError("");
                  setLines(
                    lines.map((l) =>
                      l.id === line.id ? { ...l, amount: e.target.value } : l
                    )
                  );
                }}
              />
            </Card>
          ))}
        </section>
      )}
      <Button className="w-full" disabled={!ready} onClick={review}>
        {assigning ? "Revisar asignación" : "Revisar devolución"}
      </Button>
    </div>
  );
}
