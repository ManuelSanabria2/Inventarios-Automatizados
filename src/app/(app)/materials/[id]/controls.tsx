"use client";
import { useState, useTransition } from "react";
import { Button, Card, ConfirmDialog, Input, useToast } from "@/components/ui";
import type { Alias } from "@/lib/domain/materials";
import { addAlias, removeAlias, setMaterialActive } from "../actions";

export function StatusButton({ id, active }: { id: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const label = active ? "Desactivar" : "Reactivar";
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog
        title={label + " material"}
        confirmLabel={label}
        open={open}
        onOpenChange={setOpen}
        loading={pending}
        description={
          active
            ? "El material dejará de estar disponible para nuevas operaciones. Sus saldos, movimientos y alias se conservan."
            : "El material volverá a estar disponible para nuevas operaciones."
        }
        onConfirm={() =>
          start(async () => {
            const result = await setMaterialActive(id, !active);
            setOpen(false);
            toast(
              result.ok
                ? {
                    title: active
                      ? "Material desactivado"
                      : "Material reactivado",
                    variant: "ok",
                  }
                : { title: result.error.message, variant: "error" }
            );
          })
        }
      />
    </>
  );
}

const origins: Record<string, string> = {
  manual: "Manual",
  learned: "Aprendido",
  import: "Importado",
};
export function AliasManager({
  id,
  aliases,
}: {
  id: string;
  aliases: Alias[];
}) {
  const [selected, setSelected] = useState<Alias>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const { toast } = useToast();
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-semibold">Alias</h2>
        <p className="mt-1 text-sm text-foreground-muted">
          Otras formas de escribir el nombre de este material en las hojas.
        </p>
      </div>
      <form
        className="flex gap-2 items-start"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const value = String(new FormData(form).get("alias") ?? "");
          setError("");
          start(async () => {
            const result = await addAlias(id, value);
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            form.reset();
            toast({ title: "Alias agregado", variant: "ok" });
          });
        }}
      >
        <Input
          name="alias"
          aria-label="Nuevo alias"
          placeholder="Nuevo alias"
          wrapperClassName="min-w-0"
          disabled={pending}
          onChange={() => setError("")}
        />
        <Button
          type="submit"
          className="shrink-0"
          loading={pending && !selected}
          disabled={pending}
        >
          Agregar
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-error text-sm">
          {error}
        </p>
      )}
      {aliases.length === 0 ? (
        <p className="text-sm text-foreground-muted">
          Aún no hay alias. Agrega el primero arriba.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {aliases.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <div>
                <p className="font-medium">{a.alias}</p>
                <p className="text-xs text-foreground-muted">
                  {origins[a.source]}
                </p>
              </div>
              <Button
                variant="ghost"
                className="text-error"
                aria-label={"Eliminar alias " + a.alias}
                disabled={pending}
                onClick={() => {
                  setError("");
                  setSelected(a);
                }}
              >
                Eliminar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!selected}
        title="Eliminar alias"
        description={
          "¿Quieres quitar «" + selected?.alias + "» de este material?"
        }
        variant="danger"
        confirmLabel="Eliminar"
        loading={pending}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined);
        }}
        onConfirm={() => {
          if (!selected) return;
          start(async () => {
            const result = await removeAlias(id, selected.id);
            setSelected(undefined);
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            toast({ title: "Alias eliminado", variant: "ok" });
          });
        }}
      />
    </Card>
  );
}
