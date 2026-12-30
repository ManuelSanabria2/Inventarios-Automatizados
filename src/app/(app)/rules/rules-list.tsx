"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AppShell,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  useToast,
} from "@/components/ui";
import type { MaterialRule } from "@/lib/domain/rules-engine";
import { describeRule, type CatalogMaterial } from "@/lib/domain/rule-form";
import { changeRule } from "./actions";
import { RuleEditor } from "./rule-editor";

export function RulesList({
  materials,
  rules,
}: {
  materials: CatalogMaterial[];
  rules: MaterialRule[];
}) {
  const [editor, setEditor] = useState<MaterialRule | "new" | null>(null);
  const [deleting, setDeleting] = useState<MaterialRule | null>(null);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const byId = new Map(materials.map((m) => [m.id, m]));
  const active = materials.filter((m) => m.is_active);
  const canCreate = active.length >= 2;
  function edit(rule: MaterialRule | "new" | null) {
    setEditor(rule);
    window.scrollTo(0, 0);
  }
  function change(rule: MaterialRule, remove = false) {
    start(async () => {
      try {
        const result = await changeRule(
          remove
            ? { action: "delete", id: rule.id }
            : { action: "toggle", id: rule.id, active: !rule.is_active }
        );
        if (!result.ok) {
          toast({ variant: "error", title: result.error.message });
          return;
        }
        toast({
          variant: "ok",
          title: remove
            ? "Regla eliminada"
            : rule.is_active
              ? "Regla desactivada"
              : "Regla activada",
        });
      } catch {
        toast({
          variant: "error",
          title: "No se pudo cambiar la regla. Revisa tu conexión.",
        });
      } finally {
        setDeleting(null);
      }
    });
  }

  if (editor)
    return (
      <RuleEditor
        materials={active}
        existing={editor === "new" ? undefined : editor}
        onClose={() => edit(null)}
      />
    );

  return (
    <AppShell
      title="Reglas"
      subtitle="Materiales dependientes"
      actions={
        canCreate && (
          <Button disabled={busy} onClick={() => edit("new")}>
            Nueva regla
          </Button>
        )
      }
    >
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/settings"
          className="inline-flex min-h-11 items-center font-medium text-primary"
        >
          ← Ajustes
        </Link>
        {!canCreate && (
          <EmptyState
            title="Necesitas dos materiales activos"
            description="Crea o reactiva los materiales que deben ir juntos."
            action={
              <Link
                href="/materials"
                className="inline-flex min-h-11 items-center font-medium text-primary"
              >
                Ir al catálogo →
              </Link>
            }
          />
        )}
        {canCreate && !rules.length && (
          <EmptyState
            title="¿Qué materiales van juntos?"
            description="Por ejemplo, si en la hoja aparece una T de P a P, debe haber al menos 1 m de manguera de 1/2 pulgada."
            action={
              <Button onClick={() => edit("new")}>
                Crear la primera regla
              </Button>
            }
          />
        )}
        {rules.length > 0 && (
          <>
            <p className="text-sm text-foreground-muted">
              Solo se revisan las reglas activas. Cada una se comprueba por
              separado.
            </p>
            {rules.map((rule) => {
              const source = rule.trigger_material_id
                ? byId.get(rule.trigger_material_id)
                : null;
              const target = byId.get(rule.required_material_id);
              const invalid =
                !target?.is_active ||
                (rule.trigger_material_id
                  ? !source?.is_active
                  : rule.trigger_category === target.category ||
                    !active.some((m) => m.category === rule.trigger_category));
              return (
                <Card key={rule.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-sans text-base text-foreground font-semibold wrap-anywhere">
                      {rule.name}
                    </h2>
                    <div className="flex gap-2">
                      <Badge variant={rule.is_active ? "ok" : "neutral"}>
                        {rule.is_active ? "Activa" : "Inactiva"}
                      </Badge>
                      <Badge variant={rule.severity}>
                        {rule.severity === "error" ? "Error" : "Advertencia"}
                      </Badge>
                    </div>
                  </div>
                  <p className="wrap-anywhere">{describeRule(rule, byId)}</p>
                  {rule.message && (
                    <p className="border-l-2 border-border pl-3 text-sm text-foreground-muted wrap-anywhere">
                      {rule.message}
                    </p>
                  )}
                  {invalid && (
                    <p className="text-sm text-error">
                      Revisa la selección. Cambió una categoría o hay materiales
                      inactivos.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1 border-t border-border-subtle pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => edit(rule)}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => change(rule)}
                    >
                      {rule.is_active ? "Desactivar" : "Activar"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      className="ml-auto text-error"
                      onClick={() => setDeleting(rule)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </Card>
              );
            })}
          </>
        )}
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null);
        }}
        loading={busy}
        title="¿Eliminar esta regla?"
        description={`Se eliminará «${deleting?.name}». Si quieres usarla más adelante, puedes desactivarla.`}
        confirmLabel="Eliminar regla"
        variant="danger"
        onConfirm={() => {
          if (deleting) change(deleting, true);
        }}
      />
    </AppShell>
  );
}
