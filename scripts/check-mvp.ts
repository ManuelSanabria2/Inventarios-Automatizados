import { existsSync, readdirSync, readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { parse } from "node:path";
import { serverEnvSchema } from "../src/lib/env";
import { referenceSchema } from "../src/lib/domain/extraction-metrics";

if (existsSync(".env.local")) loadEnvFile(".env.local");
let missing = 0;
function check(ok: boolean, title: string) {
  if (!ok) missing++;
  console.log((ok ? "[OK] " : "[PENDIENTE] ") + title);
}
function httpsOrigin(raw?: string) {
  if (!raw || !URL.canParse(raw)) return false;
  const url = new URL(raw);
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  );
}
function publicKey(value: string) {
  if (value.startsWith("sb_publishable_")) return value.length > 20;
  // Comprueba el tipo de la antigua clave anon, sin autenticarla.
  try {
    const payload = value.split(".")[1];
    return (
      !!payload &&
      JSON.parse(Buffer.from(payload, "base64url").toString()).role === "anon"
    );
  } catch {
    return false;
  }
}

console.log("Preparación local del MVP · sin llamadas de red ni autenticación");
const raw = process.env;
const result = serverEnvSchema.safeParse(raw);
const invalid = new Set(
  result.success
    ? []
    : result.error.issues.map((issue) => String(issue.path[0]))
);
check(
  httpsOrigin(raw.NEXT_PUBLIC_SUPABASE_URL) &&
    !invalid.has("NEXT_PUBLIC_SUPABASE_URL"),
  "URL HTTPS de Supabase"
);
check(
  publicKey(raw.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""),
  "Formato de clave publicable o anon"
);
check(!invalid.has("GEMINI_API_KEY"), "GEMINI_API_KEY privada presente");
check(
  !invalid.has("GEMINI_MODEL"),
  "Modelo de Gemini configurado o predeterminado"
);
check(!invalid.has("MAX_UPLOAD_MB"), "Tamaño máximo de archivo válido");
check(httpsOrigin(raw.SITE_URL), "SITE_URL de producción con HTTPS");
check(
  !Object.entries(raw).some(
    ([key, value]) =>
      key.startsWith("NEXT_PUBLIC_") &&
      value &&
      (/GEMINI|SECRET|SERVICE_ROLE|PASSWORD/.test(key) ||
        value.startsWith("sb_secret_") ||
        value === raw.GEMINI_API_KEY)
  ),
  "Sin credenciales privadas evidentes en variables públicas"
);
const samples = (
  existsSync("eval/samples") ? readdirSync("eval/samples") : []
).filter((name) => /\.(pdf|jpe?g|png)$/i.test(name));
let valid = 0,
  readable = 0;
for (const name of samples) {
  const specific = "eval/ground_truth/" + name + ".json";
  const path = existsSync(specific)
    ? specific
    : "eval/ground_truth/" + parse(name).name + ".json";
  try {
    const truth = referenceSchema.parse(
      JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""))
    );
    valid++;
    if (truth.legible === true) readable++;
  } catch {
    continue;
  }
}
check(
  samples.length >= 20 && valid === samples.length && readable > 0,
  "Banco real de al menos 20 hojas con referencia y subconjunto legible (" +
    samples.length +
    " muestras, " +
    valid +
    " referencias, " +
    readable +
    " legibles)"
);
console.log(
  "Migraciones locales · " +
    readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql"))
      .length
);
console.log(
  "Faltantes locales · " +
    missing +
    ". Consulta PUESTA_EN_MARCHA.md para las verificaciones remotas y de negocio."
);
if (missing) process.exitCode = 1;
