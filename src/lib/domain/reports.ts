import { z } from "zod";
import type { SearchParams } from "./materials";

export const reportKinds = [
  "installation",
  "technician",
  "material",
  "inventory",
  "sheets",
] as const;
export type ReportKind = (typeof reportKinds)[number];
export const reportNames = {
  installation: "Consumo por instalación",
  technician: "Consumo por técnico",
  material: "Consumo por material",
  inventory: "Estado de inventario",
  sheets: "Hojas",
};

export const filterLabels = {
  installation: "Instalación",
  technician: "Técnico",
  material: "Material",
  inventory: "Bodega",
};

const optionalDate = z.union([
  z.literal(""),
  z.iso.date().refine((s) => !s.startsWith("0000")),
]);
const query = z
  .object({
    kind: z.enum(reportKinds).default("installation"),
    filter: z.union([z.literal(""), z.uuid()]).default(""),
    from: optionalDate.default(""),
    to: optionalDate.default(""),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to);
export type ReportFilters = z.infer<typeof query>;
export function parseReportFilters(params: SearchParams) {
  return query.safeParse({
    kind: params.kind,
    filter: params.kind === "sheets" ? "" : params.filter,
    from: params.kind === "inventory" ? "" : params.from,
    to: params.to,
  });
}

const materialFields = {
  code: z.string(),
  material: z.string(),
  unit: z.string(),
};
const consumption = { ...materialFields, consumed: z.number().positive() };
const schemas = {
  installation: z.object({ ...consumption, installation: z.string() }),
  technician: z.object({
    ...consumption,
    technician: z.string(),
    balance: z.number(),
  }),
  material: z.object({
    ...consumption,
    technician: z.string(),
    installation: z.string(),
  }),
  inventory: z.object({
    ...materialFields,
    warehouse: z.string(),
    balance: z.number(),
  }),
  sheets: z.object({
    id: z.string(),
    filename: z.string(),
    status: z.string(),
    technician: z.string(),
    installation: z.string(),
    day: z.iso.date(),
    alerts: z.int().nonnegative(),
    confirmed_by: z.string().nullable(),
  }),
};

const headers = {
  material: "Material",
  code: "Código",
  unit: "Unidad",
  consumed: "Consumo",
  balance: "Saldo",
  technician: "Técnico",
  installation: "Instalación",
  warehouse: "Bodega",
  filename: "Archivo",
  day: "Fecha",
  status: "Estado",
  alerts: "Alertas",
  confirmed_by: "Confirmó",
};
type Field = keyof typeof headers;
export type ReportRow = Partial<Record<Field, string | number | null>> & {
  id?: string;
};
export type ReportData = { rows: ReportRow[]; sheetCount: number | null };

export function parseReportData(kind: ReportKind, input: unknown): ReportData {
  const result = z
    .object({
      sheet_count:
        kind === "inventory" || kind === "sheets"
          ? z.null()
          : z.int().nonnegative(),
      rows: schemas[kind].array(),
    })
    .parse(input);
  return { rows: result.rows, sheetCount: result.sheet_count };
}

const fields: Record<ReportKind, Field[]> = {
  installation: ["material", "code", "installation", "unit", "consumed"],
  technician: ["material", "code", "technician", "unit", "consumed", "balance"],
  material: [
    "material",
    "code",
    "technician",
    "installation",
    "unit",
    "consumed",
  ],
  inventory: ["material", "code", "warehouse", "unit", "balance"],
  sheets: [
    "filename",
    "day",
    "status",
    "technician",
    "installation",
    "alerts",
    "confirmed_by",
  ],
};

export function reportColumns(kind: ReportKind) {
  return fields[kind].map((id) => ({
    id,
    header:
      id === "balance" && kind === "technician" ? "Saldo actual" : headers[id],
    numeric: id === "consumed" || id === "balance" || id === "alerts",
  }));
}

export function localDay(iso: string) {
  return iso.split("-").reverse().join("/");
}
