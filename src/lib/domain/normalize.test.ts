import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { afterAll, beforeAll, expect, it } from "vitest";
import { normalizeText } from "./normalize";

let db: PGlite;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { unaccent, pg_trgm } });
  // Solo se simulan los objetos que Supabase crea antes de las migraciones.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role nologin;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;
    create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
  `);
  const folder = "supabase/migrations/";
  for (const file of readdirSync(folder)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync(folder + file, "utf8"));
  await db.exec("grant usage on schema extensions to authenticated");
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
it.each(sqlTests)("comprueba %s en PostgreSQL", async (name) => {
  try {
    await db.exec(readFileSync("supabase/tests/" + name, "utf8"));
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
});
