import {
  ImportProblemError,
  groupProblems,
  readImport,
} from "@/components/domain/import-file";
import { validateRows } from "@/lib/domain/excel";
import { BATCH_SIZE, importBatches } from "@/lib/domain/excel/catalog-import";
import type { StockEntry } from "@/lib/domain/excel/stock-import";
import { stockMaterials } from "./actions";

async function fingerprint(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}
export async function inspectStock(file: File) {
  const { bytes, rows, mapping } = await readImport(file, "stock_in");
  const codes = [
    ...new Set(
      rows
        .map((row) => String(row[mapping.code ?? ""] ?? "").trim())
        .filter(Boolean)
    ),
  ];
  const materials = new Map<
    string,
    { id: string; name: string; unit: string; is_active: boolean }
  >();
  for (let i = 0; i < codes.length; i += BATCH_SIZE) {
    const result = await stockMaterials(codes.slice(i, i + BATCH_SIZE));
    if (!result.ok) throw new ImportProblemError(result.error.message);
    for (const material of result.data) materials.set(material.code, material);
  }
  const existingCodes = new Map(
    Array.from(materials, ([code, m]) => [code, m.is_active])
  );
  const { validRows, errors } = validateRows(rows, mapping, "stock_in", {
    existingCodes,
  });
  const entries: StockEntry[] = [];
  const totals = validRows.map(({ code, quantity, rowNumber, note }) => {
    const material = materials.get(code);
    if (!material)
      throw new ImportProblemError(
        "El catálogo cambió. Vuelve a seleccionar el archivo."
      );
    entries.push({
      rowNumber,
      code,
      quantity,
      materialId: material.id,
      unit: material.unit,
    });
    return {
      code,
      name: material.name,
      quantity,
      unit: material.unit,
      rowNumber,
      note,
    };
  });
  const batches = importBatches(entries);
  // El archivo identifica la remisión. La segunda huella evita desplazar
  // filas entre lotes si cambia el catálogo durante una importación parcial.
  return {
    fileName: file.name,
    importId: crypto.randomUUID(),
    fileHash: await fingerprint(bytes),
    planHash: await fingerprint(
      new TextEncoder().encode(JSON.stringify(batches)).buffer
    ),
    totals,
    batches,
    errors: groupProblems(errors),
  };
}
export type StockFile = Awaited<ReturnType<typeof inspectStock>>;
