import { utils, write } from "xlsx";
import {
  reportColumns,
  reportNames,
  filterLabels,
  type ReportData,
  type ReportFilters,
} from "../reports";

// Serial de Excel para una fecha civil. No se convierte a la zona horaria del navegador.
function excelDate(day: string) {
  return {
    t: "n" as const,
    v: (Date.parse(day) - Date.UTC(1899, 11, 30)) / 86400000,
    z: "dd/mm/yyyy",
  };
}

export function buildReportWorkbook(
  data: ReportData,
  filters: ReportFilters,
  selection: string
): ArrayBuffer {
  const { kind, from, to } = filters;
  const columns = reportColumns(kind);
  const sheet = utils.aoa_to_sheet([columns.map((c) => c.header)]);
  for (const row of data.rows) {
    utils.sheet_add_aoa(
      sheet,
      [
        columns.map(({ id }) => {
          const value = row[id];
          if (id === "day" && typeof value === "string")
            return excelDate(value);
          return value ?? "";
        }),
      ],
      { origin: -1 }
    );
  }
  sheet["!cols"] = columns.map((c) => ({
    wch: c.numeric
      ? 18
      : c.id === "code" || c.id === "day" || c.id === "unit"
        ? 14
        : 32,
  }));
  if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
  const context = utils.aoa_to_sheet([
    ["Reporte", reportNames[kind]],
    ...(kind !== "sheets"
      ? [[filterLabels[kind], selection || "Todas las opciones"]]
      : []),
    ...(kind === "inventory"
      ? [["Corte", to ? excelDate(to) : "Saldo actual"]]
      : [
          ["Desde", from ? excelDate(from) : "Sin límite"],
          ["Hasta", to ? excelDate(to) : "Sin límite"],
        ]),
    ["Filas", data.rows.length],
    ...(data.sheetCount === null ? [] : [["Hojas incluidas", data.sheetCount]]),
    ["Zona horaria", "Bogotá"],
    [
      "Fecha de referencia",
      kind === "sheets"
        ? "Fecha de la hoja o, si falta, fecha de subida"
        : "Registro del movimiento",
    ],
  ]);
  context["!cols"] = [{ wch: 25 }, { wch: 55 }];
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "Datos");
  utils.book_append_sheet(book, context, "Resumen");
  return write(book, { type: "array", bookType: "xlsx", compression: true });
}
