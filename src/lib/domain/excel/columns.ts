import { z } from "zod";

export const importKindSchema = z.enum(["catalog", "stock_in"]);
export type ImportKind = z.infer<typeof importKindSchema>;

export const labels = {
  code: "Código",
  name: "Nombre",
  unit: "Unidad",
  category: "Categoría",
  minStock: "Stock mínimo",
  aliases: "Alias",
  quantity: "Cantidad",
  note: "Nota",
} as const;
export type Column = keyof typeof labels;
export type ColumnMapping = Partial<Record<Column, string>>;

const synonyms: Record<Column, string[]> = {
  code: [
    "cod",
    "referencia",
    "sku",
    "código de material",
    "código material",
    "ref",
  ],
  name: ["descripción", "ítem", "material", "nombre del material"],
  unit: ["und", "um", "unidad de medida", "unidad medida"],
  category: ["categoría del material", "cat", "grupo"],
  minStock: ["stock min", "mínimo", "existencia mínima", "inventario mínimo"],
  aliases: ["aliases", "sinónimos", "otros nombres"],
  quantity: ["cant", "qty"],
  note: ["notas", "observación", "observaciones", "comentario"],
};

export const layouts = {
  catalog: {
    required: ["code", "name", "unit"],
    optional: ["category", "minStock", "aliases"],
  },
  stock_in: { required: ["code", "quantity"], optional: ["note"] },
} satisfies Record<ImportKind, { required: Column[]; optional: Column[] }>;

function normalizeHeader(header: string) {
  return header
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function mapColumns(headers: readonly string[], kind: ImportKind) {
  const { required, optional } = layouts[kind];
  const normalized = new Map<string, string>();
  for (const header of headers) {
    const key = normalizeHeader(header);
    if (!normalized.has(key)) normalized.set(key, header);
  }
  const mapping: ColumnMapping = {};
  for (const field of [...required, ...optional]) {
    // Preferir el título de la plantilla aunque aparezca después de un sinónimo.
    for (const candidate of [labels[field], ...synonyms[field]]) {
      const original = normalized.get(normalizeHeader(candidate));
      if (original !== undefined) {
        mapping[field] = original;
        break;
      }
    }
  }
  return {
    mapping,
    missing: required.filter((field) => mapping[field] === undefined),
  };
}
