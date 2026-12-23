import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, parse } from "node:path";
import { loadEnvFile } from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { extractSheet, ExtractionError } from "../src/lib/ai/gemini-client";
import { extractionSchema } from "../src/lib/ai/extraction-schema";
import { getGeminiEnv } from "../src/lib/env";
import { checkSignature, type FileType } from "../src/lib/domain/sheet-files";
import {
  measure,
  referenceSchema,
  type Reference,
} from "../src/lib/domain/extraction-metrics";
import { report, type Evaluation } from "./eval-report";

const types: Record<string, FileType> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};
const examples = "eval/examples";
const samples = "eval/samples";

async function list(dir: string) {
  return (await readdir(dir, { withFileTypes: true }))
    .filter((f) => f.isFile() && types[parse(f.name).ext.toLowerCase()])
    .map((f) => f.name)
    .sort();
}

async function readReference(dir: string, name: string): Promise<Reference> {
  // Permite hoja.jpg.json para distinguir dos muestras con el mismo nombre base.
  const specific = join(dir, name + ".json");
  const path = existsSync(specific)
    ? specific
    : join(dir, parse(name).name + ".json");
  return referenceSchema.parse(
    JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, ""))
  );
}

async function main() {
  const { values } = parseArgs({
    options: {
      catalog: { type: "string" },
      demo: { type: "boolean" },
      "live-examples": { type: "boolean" },
      real: { type: "boolean" },
    },
  });
  if (
    [values.demo, values.real, values["live-examples"]].filter(Boolean).length >
    1
  )
    throw Error("Elige un solo modo entre --demo, --live-examples y --real.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  await mkdir(samples, { recursive: true });
  const files = await list(samples);
  if (values.real && !files.length)
    throw Error(
      "Faltan muestras en eval/samples/. No se ejecutó la evaluación real."
    );
  const exampleMode = values.demo || values["live-examples"] || !files.length;
  const simulated = exampleMode && !values["live-examples"];
  const dir = exampleMode ? examples : samples;
  const names = exampleMode ? await list(examples) : files;
  const model = simulated ? "Simulación local" : getGeminiEnv().GEMINI_MODEL;
  const references: Reference[] = [];
  for (const [i, name] of names.entries()) {
    try {
      references.push(
        await readReference(exampleMode ? examples : "eval/ground_truth", name)
      );
    } catch {
      throw Error(
        "Referencia ausente o inválida para la muestra " +
          (i + 1) +
          " en orden de nombre. Revisa eval/README.md. No se enviaron archivos."
      );
    }
  }
  console.log(
    simulated
      ? "DEMOSTRACIÓN SIMULADA. No mide la calidad de Gemini."
      : exampleMode
        ? "Gemini con ejemplos ficticios."
        : "Gemini con muestras locales."
  );
  if (values.catalog)
    console.log("Métrica de catálogo local pendiente. No se abrió el archivo.");
  if (!names.length) throw Error("No se encontraron hojas.");
  const results: Evaluation[] = [];
  let next = 0;
  let nextStart = 0;
  let quota = false;
  async function worker() {
    while (next < names.length) {
      const i = next++;
      const name = names[i]!;
      const base = parse(name);
      const mimeType = types[base.ext.toLowerCase()]!;
      const truth = references[i]!;
      const entry = { name, legible: truth.legible };
      try {
        const bytes = await readFile(join(dir, name));
        if (!checkSignature(bytes, mimeType)) throw Error("INVALID_FILE");
        if (!simulated) {
          const start = Math.max(Date.now(), nextStart);
          nextStart = start + 4000;
          await sleep(Math.max(0, start - Date.now()));
          if (quota) throw new ExtractionError("AI_QUOTA");
        }
        const result = simulated
          ? extractionSchema.parse(
              JSON.parse(
                await readFile(join(examples, base.name + ".mock.json"), "utf8")
              )
            )
          : await extractSheet({ bytes, mimeType });
        results[i] = { ...entry, ...measure(truth.lines, result.lines) };
      } catch (error) {
        const code =
          error instanceof ExtractionError ? error.code : "INVALID_SAMPLE";
        if (code === "AI_QUOTA") quota = true;
        results[i] = { ...entry, error: code, ...measure(truth.lines, []) };
      }
    }
  }
  await Promise.all([worker(), worker()]);
  const now = new Date().toISOString();
  const output = join("eval/reports", now.replace(/[:.]/g, "-") + ".md");
  await mkdir("eval/reports", { recursive: true });
  const mode = simulated
    ? "Demostración simulada con datos ficticios"
    : exampleMode
      ? "Gemini con datos ficticios"
      : "Gemini con muestras locales";
  await writeFile(output, report(results, { now, mode, model }), {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Informe guardado en " + output);
  if (results.some((r) => r.error))
    throw Error(
      "Evaluación incompleta. Revisa los errores del informe antes de interpretar las métricas."
    );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo evaluar.");
  process.exitCode = 1;
});
