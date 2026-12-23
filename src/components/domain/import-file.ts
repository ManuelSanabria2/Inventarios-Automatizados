import { useSyncExternalStore } from "react";
import {
  buildTemplate,
  WorkbookError,
  mapColumns,
  readWorkbook,
  type ImportKind,
  type RowError,
} from "@/lib/domain/excel";
import { labels } from "@/lib/domain/excel/columns";
export function downloadTemplate(kind: ImportKind) {
  const url = URL.createObjectURL(
    new Blob([buildTemplate(kind)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    kind === "catalog" ? "plantilla-catalogo.xlsx" : "plantilla-ingresos.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class ImportProblemError extends Error {}
export function importMessage(
  error: unknown,
  fallback = "No se pudo leer el archivo. Comprueba el formato y vuelve a intentarlo."
) {
  return error instanceof WorkbookError || error instanceof ImportProblemError
    ? error.message
    : fallback;
}

export async function readImport(file: File, kind: ImportKind) {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name))
    throw new ImportProblemError("Selecciona un archivo .xlsx, .xls o .csv.");
  const bytes = await file.arrayBuffer();
  const { headers, rows } = readWorkbook(bytes);
  const { mapping, missing } = mapColumns(headers, kind);
  if (missing.length)
    throw new ImportProblemError(
      "Faltan columnas obligatorias. Agrega " +
        missing.map((field) => labels[field]).join(", ") +
        "."
    );
  if (!rows.length)
    throw new ImportProblemError("El archivo no tiene filas con datos.");
  return { bytes, rows, mapping };
}
export function groupProblems(issues: RowError[]) {
  const byRow = new Map<number, string[]>();
  for (const issue of issues) {
    const messages = byRow.get(issue.rowNumber) ?? [];
    messages.push(issue.column + " · " + issue.message);
    byRow.set(issue.rowNumber, messages);
  }
  return Array.from(byRow, ([rowNumber, messages]) => ({
    rowNumber,
    message: messages.join(" "),
  }));
}

// Un cambio de archivo previo a la hidratación no se puede reproducir.
const subscribe = () => () => {};
export function useFilePickerReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
