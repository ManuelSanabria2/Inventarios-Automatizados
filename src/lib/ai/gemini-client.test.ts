import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { extractSheet } from "./gemini-client";
import { extractionSchema, responseSchema } from "./extraction-schema";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getGeminiEnv: () => ({
    GEMINI_API_KEY: "fixture",
    GEMINI_MODEL: "modelo-test",
  }),
}));
vi.mock("@google/genai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@google/genai")>()),
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const input = { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/jpeg" };
const valid = {
  header: {
    technician_name: "Ana",
    installation_reference: null,
    date_text: null,
    notes: null,
  },
  lines: [
    {
      page: 1,
      row: 1,
      description: "Mangera",
      quantity_text: "1,5",
      quantity: 1.5,
      unit: "m",
      confidence: 0.95,
      legibility: "clear",
    },
  ],
  sheet_quality: {
    blurry: false,
    cropped: false,
    rotated: false,
    comments: null,
  },
};
const answer = { text: JSON.stringify(valid) };
beforeEach(() => {
  generateContent.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("envía el original con esquema y conserva la coma y la ortografía", async () => {
  generateContent.mockResolvedValue(answer);
  expect(await extractSheet(input)).toEqual(valid);
  expect(generateContent).toHaveBeenCalledOnce();
  expect(generateContent.mock.calls[0]?.[0]).toMatchObject({
    model: "modelo-test",
    contents: [
      {
        parts: [
          { inlineData: { mimeType: input.mimeType, data: "AQID" } },
          expect.anything(),
        ],
      },
    ],
    config: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema,
      abortSignal: expect.any(AbortSignal),
    },
  });
});

it.each([
  ["{", "JSON inválido"],
  [
    JSON.stringify({ ...valid, lines: [{ ...valid.lines[0], confidence: 2 }] }),
    "lines.0.confidence",
  ],
])("repara una sola vez el formato de %s", async (bad, issue) => {
  generateContent
    .mockResolvedValueOnce({ text: bad })
    .mockResolvedValueOnce(answer);
  expect(await extractSheet(input)).toEqual(valid);
  expect(generateContent).toHaveBeenCalledTimes(2);
  expect(
    generateContent.mock.calls[1]?.[0].contents.at(-1).parts[0].text
  ).toContain(issue);
});
it("rechaza dos respuestas inválidas sin filtrar contenido", async () => {
  generateContent.mockResolvedValue({ text: "contenido privado" });
  await expect(extractSheet(input)).rejects.toMatchObject({
    code: "AI_INVALID_RESPONSE",
    message: expect.not.stringContaining("privado"),
  });
  expect(generateContent).toHaveBeenCalledTimes(2);
});
it("cancela a los 50 segundos aunque el SDK no responda al aborto", async () => {
  vi.useFakeTimers();
  generateContent.mockReturnValue(new Promise(() => {}));
  const result = expect(extractSheet(input)).rejects.toMatchObject({
    code: "AI_TIMEOUT",
  });
  await vi.advanceTimersByTimeAsync(50_000);
  await result;
  expect(generateContent.mock.calls[0]?.[0].config.abortSignal.aborted).toBe(
    true
  );
  expect(generateContent).toHaveBeenCalledOnce();
});
it.each([
  [429, "AI_QUOTA"],
  [503, "AI_UNAVAILABLE"],
  [504, "AI_TIMEOUT"],
])("clasifica HTTP %i sin reintento", async (status, code) => {
  generateContent.mockRejectedValue({ status, message: "datos privados" });
  await expect(extractSheet(input)).rejects.toMatchObject({
    code,
    message: expect.not.stringContaining("privados"),
  });
  expect(generateContent).toHaveBeenCalledOnce();
});
it.each([
  { page: 0 },
  { row: -1 },
  { confidence: -0.1 },
  { legibility: "none" },
  { quantity: "1,5" },
  { unit: undefined },
])("valida el contrato de línea %j", (patch) => {
  expect(
    extractionSchema.safeParse({
      ...valid,
      lines: [{ ...valid.lines[0], ...patch }],
    }).success
  ).toBe(false);
});

it("solo simula la extracción para la base local de Playwright", async () => {
  vi.stubEnv("INVENTORY_TEST_EXTRACTION", "playwright");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54590");
  vi.stubEnv("VERCEL", undefined);
  expect((await extractSheet(input)).lines[0]?.description).toBe(
    "Manguera de gas"
  );
  expect(generateContent).not.toHaveBeenCalled();
});
it.each([
  ["production", "http://127.0.0.1:54590"],
  ["test", "https://proyecto.example"],
])("ignora el archivo de prueba en %s con %s", async (mode, url) => {
  vi.stubEnv("NODE_ENV", mode);
  vi.stubEnv("INVENTORY_TEST_EXTRACTION", "playwright");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  generateContent.mockResolvedValue(answer);
  expect(await extractSheet(input)).toEqual(valid);
  expect(generateContent).toHaveBeenCalledOnce();
});
