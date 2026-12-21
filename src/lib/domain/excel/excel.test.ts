import { describe, expect, it } from "vitest";
import { utils, write, type WorkSheet } from "xlsx";
import {
  buildTemplate,
  readWorkbook,
  mapColumns,
  validateRows,
  catalogRowSchema,
  stockInRowSchema,
  excelRowNumber,
  type CellValue,
  type WorkbookRow,
} from "./index";

function file(...sheets: WorkSheet[]): ArrayBuffer {
  const book = utils.book_new();
  sheets.forEach((sheet, i) =>
    utils.book_append_sheet(book, sheet, "Hoja " + (i + 1))
  );
  return write(book, { type: "array", bookType: "xlsx" });
}
function workbook(cells: CellValue[][]) {
  return file(utils.aoa_to_sheet(cells));
}
const context = {
  existingCodes: new Map([
    ["T01", true],
    ["A01", true],
    ["I01", false],
  ]),
};
const catalog = mapColumns(
  ["Código", "Nombre", "Unidad", "Categoría", "Stock mínimo", "Alias"],
  "catalog"
).mapping;
const stock = mapColumns(["SKU", "Cant.", "Nota"], "stock_in").mapping;
const item = { Código: "T01", Nombre: "Tubo", Unidad: "m" };
const validateStock = (...rows: WorkbookRow[]) =>
  validateRows(rows, stock, "stock_in", context);

describe("mapColumns", () => {
  it.each(["CÓDIGO", " Cod. ", "Referencia", "sKu", "C Ó d I g o"])(
    "reconoce %s como código",
    (header) => {
      expect(mapColumns([header], "catalog").mapping.code).toBe(header);
    }
  );
  it.each(["nombre", "DeScRiPCIÓN", "ÍTEM", "Material"])(
    "reconoce %s como nombre",
    (header) => {
      expect(mapColumns([header], "catalog").mapping.name).toBe(header);
    }
  );
  it.each(["Unidad", "und", "U.M.", "unidad de medida"])(
    "reconoce %s como unidad",
    (header) => {
      expect(mapColumns([header], "catalog").mapping.unit).toBe(header);
    }
  );
  it.each(["cantidad", "CANT.", "Qty"])("reconoce %s en ingresos", (header) => {
    expect(mapColumns(["sku", header], "stock_in")).toEqual({
      mapping: { code: "sku", quantity: header },
      missing: [],
    });
  });
  it("mapea títulos desordenados con espacios, tildes y símbolos", () => {
    expect(
      mapColumns(
        [
          "CATEGORÍA",
          "Stock_MíniMo",
          "ALIAS",
          "sin usar",
          "Nombre",
          "UM",
          "Ref.",
        ],
        "catalog"
      )
    ).toEqual({
      mapping: {
        category: "CATEGORÍA",
        minStock: "Stock_MíniMo",
        aliases: "ALIAS",
        name: "Nombre",
        unit: "UM",
        code: "Ref.",
      },
      missing: [],
    });
  });
  it("prefiere títulos canónicos frente a sinónimos", () => {
    expect(
      mapColumns(["Material", "Nombre", "SKU", "Código"], "catalog").mapping
    ).toEqual({ name: "Nombre", code: "Código" });
  });
  it("lista obligatorias ausentes del catálogo", () =>
    expect(mapColumns(["Categoría", "Alias"], "catalog").missing).toEqual([
      "code",
      "name",
      "unit",
    ]));
  it("cantidad solo es obligatoria para ingresos", () => {
    expect(mapColumns(["SKU", "Nombre", "Und"], "catalog").missing).toEqual([]);
    expect(mapColumns(["SKU", "Nombre", "Und"], "stock_in").missing).toEqual([
      "quantity",
    ]);
  });
});

describe("readWorkbook", () => {
  it("recorta celdas y encabezados y salta filas vacías conservando el número físico", () => {
    const { headers, rows } = readWorkbook(
      workbook([
        [],
        [" SKU ", "Cant."],
        [" T01 ", 2],
        [],
        ["   ", null],
        ["A01", 0],
      ])
    );
    expect(headers).toEqual(["SKU", "Cant."]);
    expect(rows).toEqual([
      { SKU: "T01", "Cant.": 2 },
      { SKU: "A01", "Cant.": 0 },
    ]);
    expect(rows[1]?.[excelRowNumber]).toBe(6);
    expect(validateStock(...rows).errors).toEqual([
      {
        rowNumber: 6,
        column: "Cant.",
        code: "INVALID_QUANTITY",
        message: "La cantidad debe ser mayor que cero.",
      },
    ]);
  });
  it("selecciona la primera hoja, otra por nombre o por índice", () => {
    const book = file(
      utils.aoa_to_sheet([["SKU"], ["T01"]]),
      utils.aoa_to_sheet([["Otro"], ["A01"]])
    );
    expect(readWorkbook(book).rows).toEqual([{ SKU: "T01" }]);
    expect(readWorkbook(book, "Hoja 2").rows).toEqual([{ Otro: "A01" }]);
    expect(readWorkbook(book, 1).sheetName).toBe("Hoja 2");
  });
  it("rechaza una hoja inexistente", () => {
    expect(() => readWorkbook(workbook([["SKU"]]), "Ausente")).toThrow(
      expect.objectContaining({ code: "SHEET_NOT_FOUND" })
    );
  });
  it("conserva encabezados aunque no haya datos", () => {
    expect(readWorkbook(workbook([["SKU", "Qty"]]))).toMatchObject({
      headers: ["SKU", "Qty"],
      rows: [],
    });
  });
  it("devuelve un conjunto vacío en una hoja vacía", () => {
    expect(readWorkbook(workbook([]))).toMatchObject({ headers: [], rows: [] });
  });
  it("no sobrescribe columnas con el mismo nombre", () => {
    expect(
      readWorkbook(
        workbook([
          ["SKU", " SKU "],
          ["A", "B"],
        ])
      ).rows
    ).toEqual([{ SKU: "A", "SKU (2)": "B" }]);
  });
  it("respeta códigos con formato de ceros a la izquierda", () => {
    const sheet = utils.aoa_to_sheet([["SKU"], [42]]);
    sheet.A2.z = "00000";
    expect(readWorkbook(file(sheet)).rows).toEqual([{ SKU: "00042" }]);
  });
  it("acepta 5000 datos aunque haya huecos", () => {
    const cells = Array.from({ length: 5000 }, (_, i) => [i]);
    expect(readWorkbook(workbook([["SKU"], [], ...cells])).rows).toHaveLength(
      5000
    );
  });
  it("rechaza 5001 datos con TOO_MANY_ROWS", () => {
    expect(() =>
      readWorkbook(
        workbook([["SKU"], ...Array.from({ length: 5001 }, (_, i) => [i])])
      )
    ).toThrow(expect.objectContaining({ code: "TOO_MANY_ROWS" }));
  });
});

describe("validateRows", () => {
  it.each(["Código", "Nombre", "Unidad"])(
    "exige %s en el catálogo",
    (field) => {
      const result = validateRows(
        [{ ...item, [field]: "  " }],
        catalog,
        "catalog",
        context
      );
      expect(result.validRows).toHaveLength(0);
      expect(result.errors[0]).toMatchObject({
        rowNumber: 2,
        column: field,
        code: "REQUIRED",
      });
    }
  );
  it("reporta varias columnas de una misma fila", () => {
    expect(
      validateRows([{ Unidad: "m" }], catalog, "catalog", context).errors.map(
        (e) => e.column
      )
    ).toEqual(["Código", "Nombre"]);
  });
  it("clasifica altas y cambios incluso si el material está inactivo", () => {
    const result = validateRows(
      [item, { ...item, Código: " Nuevo " }, { ...item, Código: "I01" }],
      catalog,
      "catalog",
      context
    );
    expect(result.validRows.map((r) => r.action)).toEqual([
      "update",
      "create",
      "update",
    ]);
  });
  it("limpia alias y admite categoría y mínimo con coma", () => {
    expect(
      catalogRowSchema.parse({
        code: " T01 ",
        name: " Tubo ",
        unit: " m ",
        aliases: " Tubo ; ;PVC;  Tubito ;",
        minStock: "1,5",
        category: " PVC ",
      })
    ).toEqual({
      code: "T01",
      name: "Tubo",
      unit: "m",
      category: "PVC",
      minStock: 1.5,
      aliases: ["Tubo", "PVC", "Tubito"],
    });
  });
  it.each([-1, "varios"])("rechaza stock mínimo %s", (value) => {
    expect(
      validateRows(
        [{ ...item, "Stock mínimo": value }],
        catalog,
        "catalog",
        context
      ).errors[0]?.code
    ).toBe("INVALID_MIN_STOCK");
  });
  it("permite stock mínimo cero", () =>
    expect(
      validateRows(
        [{ ...item, "Stock mínimo": 0 }],
        catalog,
        "catalog",
        context
      ).validRows[0]?.minStock
    ).toBe(0));
  it("rechaza todas las apariciones de un código duplicado sin descartar otros", () => {
    const result = validateRows(
      [item, {}, { ...item, Código: " T01 " }, { ...item, Código: "A01" }],
      catalog,
      "catalog",
      context
    );
    expect(result.errors.map((e) => [e.rowNumber, e.code])).toEqual([
      [2, "DUPLICATE_CODE"],
      [4, "DUPLICATE_CODE"],
    ]);
    expect(result.validRows.map((r) => r.code)).toEqual(["A01"]);
  });
  it("detecta códigos duplicados en ingresos", () => {
    expect(
      validateStock(
        { SKU: "T01", "Cant.": 1 },
        { SKU: "T01", "Cant.": 2 }
      ).errors.map((e) => e.code)
    ).toEqual(["DUPLICATE_CODE", "DUPLICATE_CODE"]);
  });
  it("acepta coma decimal y nota sin exigir nombre", () => {
    expect(
      validateStock({ SKU: " T01 ", "Cant.": " 1,5 ", Nota: " Compra " })
        .validRows
    ).toEqual([{ rowNumber: 2, code: "T01", quantity: 1.5, note: "Compra" }]);
  });
  it("redondea a tres decimales", () =>
    expect(stockInRowSchema.parse({ code: 23, quantity: 1.2346 })).toEqual({
      code: "23",
      quantity: 1.235,
      note: null,
    }));
  it.each([
    -1,
    0,
    "0,0001",
    "uno",
    "2 kg",
    "1,2,3",
    Infinity,
    NaN,
    true,
    100000000000,
  ])("rechaza cantidad %s", (quantity) => {
    const result = validateStock({ SKU: "T01", "Cant.": quantity });
    expect(result.validRows).toHaveLength(0);
    expect(result.errors[0]).toMatchObject({
      column: "Cant.",
      code: "INVALID_QUANTITY",
    });
  });
  it("exige cantidad", () =>
    expect(validateStock({ SKU: "T01" }).errors[0]?.code).toBe("REQUIRED"));
  it("exige código para ingresos", () =>
    expect(validateStock({ "Cant.": 4 }).errors[0]).toMatchObject({
      column: "SKU",
      code: "REQUIRED",
    }));
  it("distingue código inexistente e inactivo", () => {
    expect(
      validateStock(
        { SKU: "X", "Cant.": 1 },
        { SKU: "I01", "Cant.": 1 }
      ).errors.map((e) => e.code)
    ).toEqual(["UNKNOWN_CODE", "INACTIVE_CODE"]);
  });
  it("acepta códigos activos e inactivos como conjuntos", () => {
    const result = validateRows(
      [
        { SKU: "T01", "Cant.": 1 },
        { SKU: "I01", "Cant.": 1 },
      ],
      stock,
      "stock_in",
      { existingCodes: new Set(["T01"]), inactiveCodes: new Set(["I01"]) }
    );
    expect(result.validRows).toHaveLength(1);
    expect(result.errors[0]?.code).toBe("INACTIVE_CODE");
  });
});

it.each(["catalog", "stock_in"] as const)(
  "la plantilla %s se lee y valida completa",
  (kind) => {
    const data = buildTemplate(kind);
    expect(data).toBeInstanceOf(ArrayBuffer);
    const { headers, rows } = readWorkbook(data);
    const { mapping, missing } = mapColumns(headers, kind);
    expect(missing).toEqual([]);
    expect(rows).toHaveLength(2);
    const result = validateRows(rows, mapping, kind, context);
    expect(result.errors).toEqual([]);
    expect(result.validRows).toHaveLength(2);
  }
);

it("distingue un archivo sin bytes de una hoja vacía", () => {
  expect(() => readWorkbook(new ArrayBuffer(0))).toThrow(
    expect.objectContaining({ code: "INVALID_WORKBOOK" })
  );
});

it("redondea empates decimales igual que numeric(14,3)", () => {
  expect(
    stockInRowSchema.parse({ code: "T01", quantity: "0,5005" }).quantity
  ).toBe(0.501);
  expect(
    stockInRowSchema.parse({ code: "T01", quantity: 1234.125 }).quantity
  ).toBe(1234.125);
});

it("rechaza mínimos negativos aunque su magnitud sea inferior a una milésima", () => {
  expect(
    validateRows(
      [{ ...item, "Stock mínimo": -0.0001 }],
      catalog,
      "catalog",
      context
    ).errors[0]?.code
  ).toBe("INVALID_MIN_STOCK");
});

it("el catálogo de ejemplo permite validar los ingresos de ejemplo", () => {
  const materials = readWorkbook(buildTemplate("catalog"));
  const created = validateRows(
    materials.rows,
    mapColumns(materials.headers, "catalog").mapping,
    "catalog",
    { existingCodes: new Set<string>() }
  );
  expect(created.validRows.map((r) => r.action)).toEqual(["create", "create"]);
  const receipts = readWorkbook(buildTemplate("stock_in"));
  const result = validateRows(
    receipts.rows,
    mapColumns(receipts.headers, "stock_in").mapping,
    "stock_in",
    { existingCodes: new Set(created.validRows.map((r) => r.code)) }
  );
  expect(result.errors).toEqual([]);
  expect(result.validRows.map((r) => r.quantity)).toEqual([12.5, 8]);
});
