import { read, utils, write, type CellObject } from "xlsx";
import { layouts, labels, type ImportKind } from "./columns";

export const MAX_ROWS = 5000;
export const excelRowNumber = Symbol("excelRowNumber");
export type CellValue = string | number | boolean | null;
export type WorkbookRow = Record<string, CellValue> & {
  readonly [excelRowNumber]?: number;
};
export type WorkbookData = {
  sheetName: string;
  sheetNames: string[];
  headers: string[];
  rows: WorkbookRow[];
};

export class WorkbookError extends Error {
  constructor(
    public readonly code:
      "TOO_MANY_ROWS" | "SHEET_NOT_FOUND" | "INVALID_WORKBOOK",
    message: string
  ) {
    super(message);
    this.name = "WorkbookError";
  }
}

function cellValue(cell: CellObject): CellValue {
  if (cell.t === "z") return null;
  if (cell.t === "e" || cell.t === "d") return cell.w ?? String(cell.v);
  if (typeof cell.v === "string") return cell.v.trim() || null;
  if (typeof cell.v === "number") {
    // Conservar los ceros iniciales de referencias con formato 00000.
    if (cell.w && /^0\d+$/.test(cell.w)) return cell.w;
    return cell.v;
  }
  if (typeof cell.v === "boolean") return cell.v;
  return null;
}

export function readWorkbook(
  arrayBuffer: ArrayBuffer,
  sheet: string | number = 0
): WorkbookData {
  if (!arrayBuffer.byteLength)
    throw new WorkbookError("INVALID_WORKBOOK", "El archivo está vacío.");
  let book;
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
    book = read(arrayBuffer, {
      type: "array",
      sheets: sheet,
      // En CSV no convertir referencias como 00123 en números o fechas.
      raw: true,
      // Los XLSX llevan la codificación dentro del XML.
      ...(zipped ? {} : { codepage: 65001 }),
      cellDates: true,
      cellHTML: false,
    });
  } catch {
    throw new WorkbookError(
      "INVALID_WORKBOOK",
      "No se pudo leer el archivo de Excel."
    );
  }
  const sheetName = typeof sheet === "number" ? book.SheetNames[sheet] : sheet;
  if (
    !sheetName ||
    !book.SheetNames.includes(sheetName) ||
    !book.Sheets[sheetName]
  ) {
    throw new WorkbookError(
      "SHEET_NOT_FOUND",
      "La hoja solicitada no existe en el archivo."
    );
  }
  const worksheet = book.Sheets[sheetName];
  // Recorrer solo celdas presentes. El rango !ref puede incluir miles de filas vacías.
  const populated = new Map<number, Map<number, CellValue>>();
  for (const address in worksheet) {
    if (!/^[A-Z]+\d+$/.test(address)) continue;
    const cell: CellObject = worksheet[address];
    const value = cellValue(cell);
    if (value === null) continue;
    const { r, c } = utils.decode_cell(address);
    let row = populated.get(r);
    if (!row) {
      if (populated.size >= MAX_ROWS + 1)
        throw new WorkbookError(
          "TOO_MANY_ROWS",
          "La hoja supera el límite de 5000 filas con datos."
        );
      row = new Map();
      populated.set(r, row);
    }
    row.set(c, value);
  }

  const [headerIndex, ...indices] = [...populated.keys()].sort((a, b) => a - b);
  const columns = new Map<number, string>();
  const used = new Set<string>();
  if (headerIndex !== undefined) {
    const cells = populated.get(headerIndex);
    for (const [col, value] of [...(cells ?? [])].sort(([a], [b]) => a - b)) {
      const title = String(value);
      let key = title;
      for (let n = 2; used.has(key); n++) key = title + " (" + n + ")";
      used.add(key);
      columns.set(col, key);
    }
  }
  const rows = indices.map((index) => {
    const row: WorkbookRow = {};
    for (const [col, value] of populated.get(index) ?? []) {
      const key = columns.get(col) ?? "__" + utils.encode_col(col);
      Object.defineProperty(row, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    Object.defineProperty(row, excelRowNumber, { value: index + 1 });
    return row;
  });
  return {
    sheetName,
    sheetNames: book.SheetNames,
    headers: [...columns.values()],
    rows,
  };
}

export function buildTemplate(kind: ImportKind): ArrayBuffer {
  const layout = layouts[kind];
  const headers = [...layout.required, ...layout.optional].map(
    (field) => labels[field]
  );
  const examples =
    kind === "catalog"
      ? [
          [
            "T01",
            'Tubería PVC 1/2"',
            "m",
            "Tubería",
            10,
            "Tubo PVC media;Tubo 1/2 pulg",
          ],
          ["A01", 'T PVC 1/2"', "und", "Accesorios", 5, "Tee PVC media"],
        ]
      : [
          ["T01", 12.5, "Compra de tubería"],
          ["A01", 8, "Accesorios"],
        ];
  const worksheet = utils.aoa_to_sheet([headers, ...examples]);
  worksheet["!cols"] = headers.map((header, i) => ({
    wch:
      Math.max(header.length, ...examples.map((row) => String(row[i]).length)) +
      4,
  }));
  const book = utils.book_new();
  utils.book_append_sheet(
    book,
    worksheet,
    kind === "catalog" ? "Catálogo" : "Ingresos"
  );
  return write(book, { type: "array", bookType: "xlsx", compression: true });
}
