import { expect, it } from "vitest";
import { write, utils } from "xlsx";
import { catalogBatches } from "./catalog-import";
import {
  readWorkbook,
  mapColumns,
  validateRows,
  type CatalogRow,
} from "./index";

function sample(index: number): CatalogRow {
  return {
    code: String(index),
    name: "Codo",
    unit: "und",
    category: null,
    aliases: [],
    minStock: null,
    rowNumber: index + 2,
    action: "create",
  };
}
it("divide 1000 filas en dos lotes y conserva el orden", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => sample(i));
  const batches = catalogBatches(rows);
  expect(batches.map((batch) => batch.length)).toEqual([500, 500]);
  expect(batches.flat()).toEqual(rows);
});
it("separa antes de 500 si el cuerpo serializado es grande", () => {
  const rows = Array.from({ length: 400 }, (_, i) => ({
    ...sample(i),
    name: "á".repeat(1000),
  }));
  expect(catalogBatches(rows).length).toBeGreaterThan(1);
});

it.each(["xls", "xlsx", "csv"] as const)(
  "lee %s con código de ceros iniciales, tildes y coma decimal",
  (format) => {
    const text =
      'Código;Nombre;Unidad;Stock mínimo;Alias\r\n0001;Tubería;m;1,5;"Tubo;Caño"';
    const sheet = utils.aoa_to_sheet([
      ["Código", "Nombre", "Unidad", "Stock mínimo", "Alias"],
      ["0001", "Tubería", "m", "1,5", "Tubo;Caño"],
    ]);
    const book = utils.book_new();
    utils.book_append_sheet(book, sheet, "Catálogo");
    const bytes =
      format === "csv"
        ? new TextEncoder().encode(text).buffer
        : write(book, { type: "array", bookType: format });
    const { headers, rows } = readWorkbook(bytes);
    const { mapping, missing } = mapColumns(headers, "catalog");
    expect(missing).toEqual([]);
    const result = validateRows(rows, mapping, "catalog", {
      existingCodes: new Set<string>(),
    });
    expect(result.validRows[0]).toMatchObject({
      code: "0001",
      name: "Tubería",
      minStock: 1.5,
      aliases: ["Tubo", "Caño"],
    });
  }
);
it("descarta códigos duplicados a ambos lados del límite de lote", () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({
    Código: String(i === 500 ? 0 : i),
    Nombre: "T",
    Unidad: "m",
  }));
  const result = validateRows(
    rows,
    mapColumns(["Código", "Nombre", "Unidad"], "catalog").mapping,
    "catalog",
    { existingCodes: new Set<string>() }
  );
  expect(result.validRows).toHaveLength(499);
  expect(result.errors.map((e) => e.rowNumber)).toEqual([2, 502]);
});
