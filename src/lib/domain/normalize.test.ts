import { readFileSync, readdirSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDatabase } from "../../../scripts/test-database";
import { afterAll, beforeAll, expect, it } from "vitest";
import { normalizeText } from "./normalize";

let db: PGlite;
beforeAll(async () => {
  db = await createTestDatabase();
}, 30000);

afterAll(async () => {
  await db?.close();
});

it("compara la función SQL migrada y TypeScript sobre la misma tabla de referencia", async () => {
  const test = readFileSync("supabase/tests/normalize_text.sql", "utf8");
  const cases = test.match(
    /\(values[\s\S]+?\) as casos\(entrada, esperado\)/i
  )?.[0];
  if (!cases)
    throw new Error("Falta la tabla de casos compartida de normalize_text.sql");
  const { rows } = await db.query<{
    entrada: string | null;
    esperado: string | null;
    actual: string | null;
  }>("select *,public.normalize_text(entrada) as actual from " + cases);
  expect(rows.length).toBeGreaterThanOrEqual(30);
  for (const row of rows) {
    expect.soft(row.actual, String(row.entrada)).toBe(row.esperado);
    expect
      .soft(normalizeText(row.entrada), String(row.entrada))
      .toBe(row.actual);
  }
});

// ledger.sql necesita psql, dblink y dos sesiones de PostgreSQL reales.
const sqlTests = readdirSync("supabase/tests").filter(
  (name) => name.endsWith(".sql") && name !== "ledger.sql"
);
for (const name of sqlTests) {
  // El catálogo importa y vuelve a importar 1.000 materiales con alias en PGlite.
  const options = name === "import_catalog.sql" ? { timeout: 15000 } : {};
  it(`comprueba ${name} en PostgreSQL`, options, async () => {
    try {
      await db.exec(readFileSync("supabase/tests/" + name, "utf8"));
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  });
}
