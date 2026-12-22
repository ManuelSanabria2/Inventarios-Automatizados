import "server-only";
import { GoogleGenAI, type Content } from "@google/genai";
import { getGeminiEnv } from "@/lib/env";
import {
  extractionSchema,
  responseSchema,
  type Extraction,
} from "./extraction-schema";
import { extractionPrompt } from "./extraction-prompt";

const messages = {
  AI_TIMEOUT: "Se agotó el tiempo de lectura. Vuelve a intentarlo.",
  AI_INVALID_RESPONSE:
    "No se pudo interpretar la lectura. Reintenta o sube una imagen más clara.",
  AI_QUOTA: "Se agotó la cuota de lectura. Intenta más tarde.",
  AI_UNAVAILABLE:
    "El servicio de lectura no está disponible. Intenta más tarde.",
};

export class ExtractionError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code]);
  }
}

function validate(text: string) {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: "JSON inválido o incompleto." };
  }
  const result = extractionSchema.safeParse(value);
  if (result.success) return { data: result.data };
  const error = result.error.issues
    .slice(0, 10)
    .map((issue) => (issue.path.join(".") || "raíz") + " (" + issue.code + ")")
    .join(", ");
  return { error };
}

export async function extractSheet({
  bytes,
  mimeType,
}: {
  bytes: Uint8Array;
  mimeType: string;
}): Promise<Extraction> {
  if (
    process.env.NODE_ENV !== "production" &&
    !process.env.VERCEL &&
    process.env.INVENTORY_TEST_EXTRACTION === "playwright" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54590"
  ) {
    const fixture = await import("../../../e2e/extraction.json");
    return extractionSchema.parse(fixture.default);
  }
  const { GEMINI_API_KEY, GEMINI_MODEL } = getGeminiEnv();
  const controller = new AbortController();
  // El límite es compartido por la lectura y su posible reparación.
  const timer = setTimeout(() => controller.abort(), 50_000);
  const expired = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(new ExtractionError("AI_TIMEOUT")),
      { once: true }
    );
  });
  try {
    const client = new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: { retryOptions: { attempts: 1 } },
    });
    const contents: Content[] = [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType,
              data: Buffer.from(bytes).toString("base64"),
            },
          },
          { text: "Transcribe la hoja siguiendo el contrato de extracción." },
        ],
      },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await Promise.race([
        expired,
        client.models.generateContent({
          model: GEMINI_MODEL,
          contents: [...contents],
          config: {
            abortSignal: controller.signal,
            systemInstruction: extractionPrompt,
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema,
          },
        }),
      ]);
      const text = response.text ?? "";
      const result = validate(text);
      if (result.data) return result.data;
      if (text) contents.push({ role: "model", parts: [{ text }] });
      contents.push({
        role: "user",
        parts: [
          {
            text:
              "Error de validación: " +
              result.error +
              " Repara el formato según el esquema. Devuelve el JSON completo sin cambiar la transcripción.",
          },
        ],
      });
    }
    throw new ExtractionError("AI_INVALID_RESPONSE");
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    const status =
      error && typeof error === "object" && "status" in error
        ? error.status
        : undefined;
    if (
      controller.signal.aborted ||
      status === 408 ||
      status === 504 ||
      (error instanceof Error && error.name === "AbortError")
    )
      throw new ExtractionError("AI_TIMEOUT");
    throw new ExtractionError(status === 429 ? "AI_QUOTA" : "AI_UNAVAILABLE");
  } finally {
    clearTimeout(timer);
  }
}
