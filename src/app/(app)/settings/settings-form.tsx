"use client";
import { useState, useTransition } from "react";
import { Button, Card, Input, NumberInput } from "@/components/ui";
import {
  recommendedSettings,
  settingsSchema,
  type SettingsFormData,
} from "@/lib/settings-schema";
import type { Result } from "@/lib/auth/actions";
import { saveSettings } from "./actions";

const fields = [
  [
    "match_auto_threshold",
    "Asignación automática",
    "Desde este puntaje se elige un material del catálogo sin pedirte que lo selecciones.",
  ],
  [
    "match_review_threshold",
    "Revisión manual",
    "Desde este puntaje se sugiere un material para que lo revises si no alcanza la asignación automática.",
  ],
  [
    "low_confidence_threshold",
    "Baja confianza en la lectura",
    "Por debajo de este valor se avisa que la escritura de la hoja puede haberse leído mal.",
  ],
  [
    "outlier_factor",
    "Factor de cantidad atípica",
    "Con un factor de 2 se avisa cuando la cantidad supera el doble de lo habitual.",
  ],
  [
    "outlier_min_samples",
    "Mínimo de muestras",
    "Cantidad mínima de hojas anteriores que se necesitan para avisar de una cantidad fuera de lo normal.",
  ],
] as const;
type Draft = Record<keyof SettingsFormData, string>;
function draft(data: SettingsFormData): Draft {
  return {
    company: data.company,
    fullName: data.fullName,
    match_auto_threshold: String(data.match_auto_threshold),
    match_review_threshold: String(data.match_review_threshold),
    low_confidence_threshold: String(data.low_confidence_threshold),
    outlier_factor: String(data.outlier_factor),
    outlier_min_samples: String(data.outlier_min_samples),
  };
}
export function SettingsForm({ initial }: { initial: SettingsFormData }) {
  const [values, setValues] = useState(() => draft(initial));
  const [errors, setErrors] = useState<Partial<Draft>>({});
  const [result, setResult] = useState<Result>();
  const [pending, start] = useTransition();
  function bind(key: keyof Draft) {
    return {
      name: key,
      value: values[key],
      error: errors[key],
      required: true,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setResult(undefined);
        setErrors({});
        setValues({ ...values, [key]: event.target.value });
      },
    };
  }
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = settingsSchema.safeParse(values);
        setResult(undefined);
        if (!parsed.success) {
          const issues = parsed.error.issues;
          setErrors(
            Object.fromEntries(issues.map((i) => [i.path[0], i.message]))
          );
          const first = event.currentTarget.elements.namedItem(
            String(issues[0]?.path[0])
          );
          if (first instanceof HTMLElement) first.focus();
          return;
        }
        const form = new FormData(event.currentTarget);
        start(async () => {
          const res = await saveSettings(form);
          if (res.ok) setValues(draft(parsed.data));
          setResult(res);
        });
      }}
    >
      <fieldset disabled={pending} className="space-y-5 min-w-0">
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Empresa y perfil</h2>
          <Input
            label="Nombre de la empresa"
            hint="Es el nombre que aparece en el panel de inicio."
            autoComplete="organization"
            maxLength={120}
            {...bind("company")}
          />
          <Input
            label="Nombre completo"
            hint="Tu nombre identifica quién trabaja con el inventario."
            autoComplete="name"
            maxLength={120}
            {...bind("fullName")}
          />
        </Card>
        <Card className="space-y-5 p-5">
          <div>
            <h2 className="text-lg font-semibold">Lectura de hojas</h2>
            <p className="text-sm text-foreground-muted">
              Usa puntajes de 0 a 1. Por ejemplo, 0,85 equivale al 85 %.
            </p>
          </div>
          {fields.map(([key, label, hint], index) => (
            <div key={key}>
              {index === 3 && (
                <h2 className="mb-4 border-t border-border-subtle pt-5 text-lg font-semibold">
                  Cantidades fuera de lo normal
                </h2>
              )}
              <NumberInput
                {...bind(key)}
                label={label}
                hint={hint}
                allowDecimal={key !== "outlier_min_samples"}
              />
            </div>
          ))}
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              setValues(
                draft({
                  company: values.company,
                  fullName: values.fullName,
                  ...recommendedSettings,
                })
              );
              setErrors({});
              setResult({
                ok: true,
                data: "Valores recomendados listos. Guarda los cambios para aplicarlos.",
              });
            }}
          >
            Restablecer valores recomendados
          </Button>
        </Card>
        {result && (
          <p
            className={result.ok ? "text-success" : "text-error"}
            role={result.ok ? "status" : "alert"}
          >
            {result.ok ? result.data : result.error.message}
          </p>
        )}
        <Button
          loading={pending}
          loadingText="Guardando…"
          type="submit"
          className="w-full"
        >
          Guardar cambios
        </Button>
      </fieldset>
    </form>
  );
}
