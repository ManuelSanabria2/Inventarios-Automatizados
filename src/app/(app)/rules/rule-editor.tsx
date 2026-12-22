"use client";
import { useMemo, useState, useTransition } from "react";
import {
  AppShell,
  Badge,
  Button,
  Card,
  Combobox,
  Input,
  NumberInput,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";
import type { MaterialRule } from "@/lib/domain/rules-engine";
import {
  describeRule,
  ruleFields,
  ruleError,
  sameCategory,
  type CatalogMaterial,
} from "@/lib/domain/rule-form";
import { saveRule } from "./actions";
import { RulePreview } from "./rule-preview";

type Props = {
  materials: CatalogMaterial[];
  existing?: MaterialRule;
  onClose: () => void;
};
export function RuleEditor({ materials, existing, onClose }: Props) {
  const [kind, setKind] = useState(
    existing?.trigger_category ? "category" : "material"
  );
  const [trigger, setTrigger] = useState(existing?.trigger_material_id ?? "");
  const [category, setCategory] = useState(existing?.trigger_category ?? "");
  const [required, setRequired] = useState(
    existing?.required_material_id ?? ""
  );
  const [mode, setMode] = useState(existing?.mode ?? "min_fixed");
  const [value, setValue] = useState(
    String(existing?.value ?? 1).replace(".", ",")
  );
  const [severity, setSeverity] = useState(existing?.severity ?? "warning");
  const [message, setMessage] = useState(existing?.message ?? "");
  const [name, setName] = useState(existing?.name ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const { toast } = useToast();

  const byId = useMemo(
    () => new Map(materials.map((m) => [m.id, m])),
    [materials]
  );
  const options = useMemo(
    () =>
      materials.map((m) => ({
        label: m.name + " · " + m.code,
        value: m.id,
        hint: [m.category, m.unit].filter(Boolean).join(" · "),
      })),
    [materials]
  );
  const categories = useMemo(
    () =>
      [...new Set(materials.flatMap((m) => (m.category ? [m.category] : [])))]
        .sort((a, b) => a.localeCompare(b, "es"))
        .map((value) => ({ value, label: value })),
    [materials]
  );
  const grouped = kind === "category";
  const source = grouped
    ? materials.find((m) => m.category === category)
    : byId.get(trigger);
  const target = byId.get(required);
  const suggested =
    source && target
      ? (grouped ? category : source.name) + " + " + target.name
      : "Ej. Conexión de la T";
  const parsed = ruleFields.safeParse({
    trigger_material_id: grouped ? null : trigger,
    trigger_category: grouped ? category : null,
    required_material_id: required,
    mode,
    value,
    severity,
    message,
    name: name.trim() || suggested,
  });
  const conflict =
    grouped && category && category === target?.category
      ? sameCategory
      : source && target && source.id === target.id
        ? "Elige un material requerido diferente al que activa la regla."
        : "";
  const valid =
    source && target && !conflict && parsed.success ? parsed.data : null;

  function submit() {
    if (pending) return;
    if (!valid)
      return setError(
        conflict ||
          (!parsed.success
            ? ruleError(parsed.error)
            : "Selecciona materiales activos del catálogo.")
      );
    setError("");
    start(async () => {
      try {
        const res = await saveRule(existing?.id ?? null, valid);
        if (!res.ok) {
          setError(res.error.message);
          return;
        }
        toast({
          title: existing ? "Regla guardada" : "Regla creada",
          variant: "ok",
        });
        onClose();
      } catch {
        setError(
          "No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo."
        );
      }
    });
  }

  return (
    <AppShell
      title={existing ? "Editar regla" : "Nueva regla"}
      activeHref="/settings"
      actions={
        <Button variant="ghost" disabled={pending} onClick={onClose}>
          Cancelar
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onChange={() => setError("")}
        noValidate
      >
        <fieldset
          disabled={pending}
          className="grid min-w-0 items-start gap-4 lg:grid-cols-2"
        >
          <div className="min-w-0 space-y-4">
            <Card className="space-y-4 p-4 sm:p-5">
              <h2 className="font-semibold">
                1. ¿Qué debe aparecer en la hoja?
              </h2>
              <Select
                label="Activar la regla por"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                options={[
                  { label: "Un material", value: "material" },
                  {
                    label: "Una categoría completa",
                    value: "category",
                    disabled: !categories.length,
                  },
                ]}
              />
              {grouped ? (
                <Combobox
                  required
                  label="Categoría"
                  placeholder="Selecciona una categoría"
                  options={categories}
                  value={category}
                  onChange={(v) => {
                    setCategory(v);
                    setError("");
                  }}
                />
              ) : (
                <Combobox
                  required
                  label="Material que activa la regla"
                  options={options}
                  value={trigger}
                  placeholder="Ej. T de P a P"
                  searchPlaceholder="Buscar nombre o código"
                  onChange={(v) => {
                    setTrigger(v);
                    setError("");
                  }}
                />
              )}
              <h2 className="border-t border-border-subtle pt-4 font-semibold">
                2. ¿Qué material debe acompañarlo?
              </h2>
              <Combobox
                label="Material requerido"
                required
                options={options}
                value={required}
                placeholder='Ej. Manguera 1/2"'
                searchPlaceholder="Buscar nombre o código"
                onChange={(v) => {
                  setRequired(v);
                  setError("");
                }}
                error={conflict || undefined}
              />
              {!conflict &&
                source &&
                target &&
                source.category !== target.category && (
                  <p
                    className="rounded-lg bg-warning-bg p-3 text-sm text-warning-fg"
                    role="status"
                  >
                    <Badge variant="warning">Categorías distintas</Badge>{" "}
                    Verifica que {source.category || "Sin categoría"} y{" "}
                    {target.category || "Sin categoría"} deban ir juntas.
                  </p>
                )}
              <Select
                label="Cómo calcular la cantidad"
                value={mode}
                onChange={(e) =>
                  setMode(
                    e.target.value === "min_fixed"
                      ? "min_fixed"
                      : "per_trigger_unit"
                  )
                }
                options={[
                  { value: "min_fixed", label: "Mínimo fijo por hoja" },
                  { value: "per_trigger_unit", label: "Por cada unidad usada" },
                ]}
                hint={
                  mode === "min_fixed"
                    ? "Se exige una sola vez, aunque se repita el material."
                    : "Se multiplica por la cantidad total que activa la regla."
                }
              />
              <NumberInput
                label={
                  mode === "min_fixed"
                    ? "Cantidad mínima"
                    : "Cantidad por unidad"
                }
                unit={target?.unit}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </Card>
            <Card className="space-y-4 p-4 sm:p-5">
              <h2 className="font-semibold">
                3. ¿Cómo quieres avisar del faltante?
              </h2>
              <Select
                label="Tipo de aviso"
                value={severity}
                onChange={(e) =>
                  setSeverity(
                    e.target.value === "warning" ? "warning" : "error"
                  )
                }
                options={[
                  { label: "Advertencia", value: "warning" },
                  { label: "Error", value: "error" },
                ]}
                hint={
                  severity === "warning"
                    ? "Sirve para recordar que revises el faltante."
                    : "Deberás reconocer el error antes de confirmar la hoja."
                }
              />
              <Textarea
                label="Mensaje opcional"
                rows={2}
                placeholder="Si lo dejas vacío, se indicará cuánto falta."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <Input
                label="Nombre de la regla"
                value={name}
                placeholder={suggested}
                onChange={(e) => setName(e.target.value)}
                hint="Puedes dejar el nombre sugerido."
              />
            </Card>
          </div>
          <div className="min-w-0 space-y-4">
            <Card className="space-y-3 p-4 sm:p-5">
              <Badge variant="neutral">Vista previa</Badge>
              <p className="font-medium wrap-anywhere">
                {valid
                  ? describeRule(valid, byId)
                  : "Selecciona los materiales y escribe una cantidad para probar la regla."}
              </p>
              <RulePreview
                key={kind + ":" + source?.id}
                rule={valid}
                materials={byId}
                options={options}
                firstId={source?.id}
              />
            </Card>
            {existing && !existing.is_active && (
              <p className="text-sm text-foreground-muted">
                La prueba simula la regla activa. Al guardar seguirá
                desactivada.
              </p>
            )}
            {error && (
              <p
                className="rounded-lg bg-error-bg p-3 text-sm text-error-fg"
                role="alert"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="w-full"
              loading={pending}
              loadingText="Guardando…"
            >
              Guardar regla
            </Button>
          </div>
        </fieldset>
      </form>
    </AppShell>
  );
}
