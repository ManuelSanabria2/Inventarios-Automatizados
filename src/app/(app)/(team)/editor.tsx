"use client";

import { useId, useState, useTransition } from "react";
import { Button, Input, Sheet, useToast, ConfirmDialog } from "@/components/ui";
import {
  technicianSchema,
  installationSchema,
  type Technician,
  type Installation,
  type StatusChange,
} from "@/lib/domain/team";
import { saveTechnician, saveInstallation, changeStatus } from "./actions";

type Props =
  | { kind: "technician"; item?: Technician }
  | { kind: "installation"; item?: Installation };

export function Editor(props: Props) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const form = useId();
  const { toast } = useToast();
  const technician = props.kind === "technician";
  const title = technician
    ? props.item
      ? "Editar técnico"
      : "Nuevo técnico"
    : props.item
      ? "Editar instalación"
      : "Nueva instalación";
  return (
    <>
      <Button
        variant={props.item ? "outline" : "primary"}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {props.item ? "Editar" : title}
      </Button>
      <Sheet
        title={title}
        open={open}
        onOpenChange={(v) => {
          if (!pending) setOpen(v);
        }}
        footer={
          <>
            {error && (
              <p role="alert" className="w-full text-sm text-error">
                {error}
              </p>
            )}
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              form={form}
              type="submit"
              loading={pending}
              loadingText="Guardando…"
            >
              Guardar
            </Button>
          </>
        }
      >
        <form
          id={form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const parsed = (
              technician ? technicianSchema : installationSchema
            ).safeParse(Object.fromEntries(fields));
            if (!parsed.success) {
              const issue = parsed.error.issues[0];
              setError(issue?.message ?? "Revisa los datos.");
              const field = event.currentTarget.elements.namedItem(
                String(issue?.path[0])
              );
              if (field instanceof HTMLElement) field.focus();
              return;
            }
            setError("");
            start(async () => {
              const save = technician ? saveTechnician : saveInstallation;
              const result = await save(props.item?.id ?? null, fields);
              if (!result.ok) {
                setError(result.error.message);
                return;
              }
              setOpen(false);
              toast({
                title: technician
                  ? props.item
                    ? "Técnico actualizado"
                    : "Técnico y bodega creados"
                  : props.item
                    ? "Instalación actualizada"
                    : "Instalación creada",
                variant: "ok",
              });
            });
          }}
        >
          <fieldset className="min-w-0 space-y-4" disabled={pending}>
            {props.kind === "technician" ? (
              <>
                <Input
                  name="full_name"
                  label="Nombre completo"
                  required
                  defaultValue={props.item?.full_name}
                  placeholder="Ej. Camilo Rojas"
                />
                <Input
                  name="phone"
                  label="Teléfono"
                  type="tel"
                  defaultValue={props.item?.phone ?? ""}
                  placeholder="Ej. 300 123 4567"
                />
                {!props.item && (
                  <p className="text-sm text-foreground-muted">
                    Al guardar se creará una bodega para este técnico.
                  </p>
                )}
              </>
            ) : (
              <>
                <Input
                  name="code"
                  label="Código"
                  required
                  defaultValue={props.item?.code}
                  placeholder="Ej. OB-042"
                  hint="Usa un código distinto para cada instalación."
                />
                <Input
                  name="name"
                  label="Nombre de la obra"
                  required
                  defaultValue={props.item?.name}
                  placeholder="Ej. Edificio Arrayanes"
                />
                <Input
                  name="address"
                  label="Dirección"
                  defaultValue={props.item?.address ?? ""}
                  placeholder="Ej. Calle 14 # 23-10"
                />
              </>
            )}
          </fieldset>
        </form>
      </Sheet>
    </>
  );
}

type Target =
  | { kind: "technician"; item: Technician }
  | { kind: "installation"; item: Installation };

export function StatusButton(props: Target) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [warning, setWarning] = useState("");
  const { toast } = useToast();
  const tech = props.kind === "technician" ? props.item : null;
  const work = props.kind === "installation" ? props.item : null;
  const closing = tech ? tech.is_active : work?.status === "open";
  const label = tech
    ? closing
      ? "Desactivar"
      : "Reactivar"
    : closing
      ? "Cerrar"
      : "Reabrir";
  const description = tech
    ? closing
      ? (tech.item_count
          ? "Debe devolver el material pendiente antes de desactivarlo. Puedes continuar y seguirá disponible en los selectores mientras tenga saldo. "
          : "") + "Se conservarán su historial y su bodega."
      : "Volverá a estar disponible para asignaciones y hojas."
    : closing
      ? "La obra dejará de aparecer en las opciones para nuevas asignaciones y hojas. Se conservará su historial."
      : "La obra volverá a estar disponible para asignaciones y hojas.";
  const change: StatusChange = tech
    ? {
        kind: "technician",
        id: tech.id,
        active: !closing,
        acknowledged: tech.item_count > 0 || !!warning,
      }
    : {
        kind: "installation",
        id: props.item.id,
        status: closing ? "closed" : "open",
      };
  return (
    <>
      <Button
        variant="ghost"
        className={tech && closing ? "text-error" : ""}
        onClick={() => {
          setWarning("");
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={label + (tech ? " a " : " ") + (tech?.full_name ?? work?.name)}
        description={warning || description}
        confirmLabel={warning ? "Desactivar de todos modos" : label}
        variant={closing ? "danger" : "primary"}
        loading={pending}
        onConfirm={() =>
          start(async () => {
            const result = await changeStatus(change);
            if (!result.ok && result.error.code === "STOCK_PENDING") {
              setWarning(result.error.message);
              return;
            }
            setOpen(false);
            if (!result.ok) {
              toast({ title: result.error.message, variant: "error" });
              return;
            }
            toast({
              title: tech
                ? closing
                  ? "Técnico desactivado"
                  : "Técnico reactivado"
                : closing
                  ? "Instalación cerrada"
                  : "Instalación reabierta",
              variant: "ok",
            });
          })
        }
      />
    </>
  );
}
