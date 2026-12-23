import { z } from "zod";

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string({
        error: "Falta NEXT_PUBLIC_SUPABASE_URL (URL del proyecto de Supabase).",
      })
      .url("NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida.")
  ),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.preprocess(
    emptyToUndefined,
    z
      .string({
        error:
          "Falta NEXT_PUBLIC_SUPABASE_ANON_KEY (clave pública de Supabase).",
      })
      .min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY no puede estar vacía.")
  ),
  MAX_UPLOAD_MB: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({
        error: "MAX_UPLOAD_MB debe ser un número entero positivo.",
      })
      .int("MAX_UPLOAD_MB debe ser un número entero.")
      .positive("MAX_UPLOAD_MB debe ser mayor que cero.")
      .max(15, "MAX_UPLOAD_MB no puede superar el límite de Storage de 15 MB.")
      .default(15)
  ),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function formatZodEnvError(error: z.ZodError, scope: string): Error {
  const details = error.issues
    .map((issue) => {
      const path = issue.path.join(".") || "desconocida";
      return `- ${path}: ${issue.message}`;
    })
    .join("\n");

  return new Error(
    `Configuración inválida en variables de entorno (${scope}):\n${details}`
  );
}

export function parsePublicEnv(raw: {
  NEXT_PUBLIC_SUPABASE_URL: string | undefined;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string | undefined;
  MAX_UPLOAD_MB: string | undefined;
}): PublicEnv {
  const parsed = publicEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatZodEnvError(parsed.error, "públicas");
  }
  return parsed.data;
}

let cachedPublicEnv: PublicEnv | null = null;

export function getPublicEnv(): PublicEnv {
  if (cachedPublicEnv && process.env.NODE_ENV !== "test") {
    return cachedPublicEnv;
  }

  // Referencias estáticas obligatorias para que Next.js inyecte NEXT_PUBLIC_* en el cliente.
  const env = parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    MAX_UPLOAD_MB: process.env.MAX_UPLOAD_MB,
  });

  if (process.env.NODE_ENV !== "test") {
    cachedPublicEnv = env;
  }

  return env;
}
