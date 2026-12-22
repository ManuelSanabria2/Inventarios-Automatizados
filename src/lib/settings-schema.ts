import { z } from "zod";
import { onboardingSchema } from "./auth/schemas";
import type { Tables } from "./types/database";

export type OrgSettings = Omit<Tables<"org_settings">, "org_id">;
export const recommendedSettings: OrgSettings = {
  match_auto_threshold: 0.85,
  match_review_threshold: 0.5,
  low_confidence_threshold: 0.7,
  outlier_factor: 2,
  outlier_min_samples: 5,
};

function numeric(schema: z.ZodNumber) {
  return z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const input = value.trim().replace(",", ".");
    return /^(?:\d+\.?\d*|\.\d+)$/.test(input) ? Number(input) : NaN;
  }, schema);
}
const number = z.number({ error: "Escribe un número válido." });
const threshold = numeric(
  number.min(0, "Usa un valor entre 0 y 1.").max(1, "Usa un valor entre 0 y 1.")
);
export const orgSettingsSchema = z
  .object({
    match_auto_threshold: threshold,
    match_review_threshold: threshold,
    low_confidence_threshold: threshold,
    outlier_factor: numeric(number.min(1, "El factor debe ser al menos 1.")),
    outlier_min_samples: numeric(
      number
        .int("Escribe una cantidad entera.")
        .min(1, "Se necesita al menos una muestra.")
        .max(2147483647, "La cantidad de muestras es demasiado grande.")
    ),
  })
  .refine((data) => data.match_auto_threshold > data.match_review_threshold, {
    path: ["match_auto_threshold"],
    message: "El umbral de asignación automática debe superar al de revisión.",
  });
export const settingsSchema = orgSettingsSchema.safeExtend(
  onboardingSchema.shape
);
export type SettingsFormData = z.output<typeof settingsSchema>;
