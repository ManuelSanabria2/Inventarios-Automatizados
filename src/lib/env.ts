import "server-only";
import { z } from "zod";
import { formatZodEnvError, publicEnvSchema } from "./env.public";

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

const geminiEnvSchema = z.object({
  GEMINI_API_KEY: z.preprocess(
    emptyToUndefined,
    z
      .string({
        error: "Falta GEMINI_API_KEY (clave privada de Gemini en el servidor).",
      })
      .min(1, "GEMINI_API_KEY no puede estar vacía.")
  ),
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z
      .string({
        error: "GEMINI_MODEL debe ser un nombre de modelo válido.",
      })
      .min(1, "GEMINI_MODEL no puede estar vacío.")
      .default("gemini-3.5-flash-lite")
  ),
});

export const serverEnvSchema = publicEnvSchema.extend(geminiEnvSchema.shape);

// La evaluación local de Gemini no necesita un proyecto de Supabase.
export function getGeminiEnv() {
  const result = geminiEnvSchema.safeParse(process.env);
  if (!result.success) throw formatZodEnvError(result.error, "Gemini");
  return result.data;
}

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(
  raw: Record<string, string | undefined>
): ServerEnv {
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatZodEnvError(parsed.error, "servidor");
  }
  return parsed.data;
}

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedServerEnv && process.env.NODE_ENV !== "test") {
    return cachedServerEnv;
  }

  const env = parseServerEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    MAX_UPLOAD_MB: process.env.MAX_UPLOAD_MB,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
  });

  if (process.env.NODE_ENV !== "test") {
    cachedServerEnv = env;
  }

  return env;
}
