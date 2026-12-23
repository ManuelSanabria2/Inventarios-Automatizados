/**
 * export-client-data.mjs
 *
 * Exporta todos los datos del cliente a archivos Excel, uno por tabla.
 * Está pensado para ejecutarse en el servidor (o en un entorno de administración)
 * con la clave de servicio de Supabase (SERVICE_ROLE_KEY), que nunca se sube al
 * repositorio y solo se usa para esta tarea de respaldo.
 *
 * Requisitos:
 *   - SUPABASE_URL (URL del proyecto de Supabase)
 *   - SUPABASE_SERVICE_ROLE_KEY (clave de servicio, solo servidor)
 *
 * Uso:
 *   node scripts/export-client-data.mjs
 *
 * Los archivos se escriben en la carpeta export/ del proyecto.
 */

import { createClient } from "@supabase/supabase-js";
import { writeFile } from "fs/promises";
import { mkdir } from "fs/promises";
import { join } from "path";
import { utils, write } from "xlsx";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "Faltan variables de entorno: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Tablas a exportar (orden importa para claves foráneas, aunque aquí solo leemos)
const TABLES = [
  "organizations",
  "profiles",
  "org_settings",
  "materials",
  "material_aliases",
  "technicians",
  "installations",
  "warehouses",
  "inventory_movements",
  "sheets",
  "sheet_lines",
  "material_rules",
  "stock_imports",
  "transfer_requests",
  "extraction_limits",
];

async function exportTable(tableName) {
  console.log(`Exportando ${tableName}...`);
  const { data, error } = await supabase.from(tableName).select("*");

  if (error) {
    console.error(`Error exportando ${tableName}:`, error.message);
    return;
  }

  const rows = data ?? [];
  const worksheet = utils.json_to_sheet(rows);

  // Ajustar ancho de columnas automáticamente (aproximado)
  const columns = Object.keys(rows[0] ?? {});
  const widths = columns.map((col) => {
    const maxLen = Math.max(
      col.length,
      ...rows.map((r) => String(r[col] ?? "").length)
    );
    return { wch: Math.min(maxLen + 2, 60) };
  });
  worksheet["!cols"] = widths;

  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, worksheet, tableName.slice(0, 31));

  const xlsxBuffer = write(workbook, { type: "buffer", bookType: "xlsx" });

  const dir = join(process.cwd(), "export");
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${tableName}.xlsx`);
  await writeFile(filePath, xlsxBuffer);

  console.log(`  ${rows.length} filas → ${filePath}`);
}

async function main() {
  const dir = join(process.cwd(), "export");
  await mkdir(dir, { recursive: true });

  for (const table of TABLES) {
    await exportTable(table);
  }

  console.log("\nExportación completada. Archivos en ./export/");
}

main().catch((err) => {
  console.error("Error inesperado:", err);
  process.exit(1);
});
