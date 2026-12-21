import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { format, resolveConfig } from "prettier";

const destination = "src/lib/types/database.ts";
const args = ["gen", "types", "typescript", "--schema", "public"];
// Sin argumentos se usa el proyecto local de Supabase CLI.
if (process.env.DB_TYPES_URL) args.push(`--remote=${process.env.DB_TYPES_URL}`);

const generated = execFileSync(
  process.execPath,
  ["node_modules/supabase/dist/supabase.js", ...args],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
);
if (!generated.includes("export type Database")) {
  throw new Error("Supabase no devolvió los tipos de la base.");
}
const formatted = await format(generated, {
  ...(await resolveConfig(destination)),
  filepath: destination,
});
await writeFile(destination, formatted);
