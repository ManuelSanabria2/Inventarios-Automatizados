import { z } from "zod";
import { amountSchema } from "./transfers";
import { formatQuantity, type SearchParams } from "./materials";

export const movementNames = {
  stock_in: "Ingreso",
  transfer_out: "Salida por asignación",
  transfer_in: "Entrada por asignación",
  return_out: "Salida por devolución",
  return_in: "Entrada por devolución",
  consumption: "Consumo",
  consumption_reversal: "Anulación de consumo",
  adjustment: "Ajuste",
};
export function lowStock(balance: number, minimum: number | null) {
  return minimum !== null && balance <= minimum;
}
export function signed(qty: number) {
  return (qty > 0 ? "+" : "") + formatQuantity(qty);
}
const formatter = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  dateStyle: "medium",
  timeStyle: "short",
});
export function localTime(date: string) {
  return formatter.format(new Date(date));
}

export function historyFilters(params: SearchParams) {
  const field = (key: string) =>
    typeof params[key] === "string" ? params[key] : "";
  const id = (key: string) => z.uuid().safeParse(field(key)).data ?? "";
  const date = (key: string) => z.iso.date().safeParse(field(key)).data ?? "";
  const type = field("type");
  return {
    material: id("material"),
    technician: id("technician"),
    installation: id("installation"),
    type: Object.hasOwn(movementNames, type) ? type : "",
    from: date("from"),
    to: date("to"),
  };
}
export type HistoryFilters = ReturnType<typeof historyFilters>;
export const adjustmentSchema = z.object({
  warehouseId: z.uuid(),
  materialId: z.uuid(),
  direction: z.enum(["add", "subtract"]),
  quantity: amountSchema,
  reason: z
    .string()
    .trim()
    .refine(
      (s) => Array.from(s).length >= 5,
      "Escribe un motivo de al menos 5 caracteres."
    ),
});
export const confirmationSchema = adjustmentSchema.extend({
  expected: z.number(),
  confirmed: z.literal(true),
});
export const previewSchema = z.object({
  warehouse: z.string(),
  name: z.string(),
  code: z.string(),
  unit: z.string(),
  before: z.number(),
  after: z.number(),
});
export type Preview = z.infer<typeof previewSchema>;
