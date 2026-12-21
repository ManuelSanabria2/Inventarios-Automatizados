import { z } from "zod";
import type { Database } from "@/lib/types/database";
import { formatQuantity } from "./materials";

export type Stock =
  Database["public"]["Functions"]["transfer_stock"]["Returns"][number];
export type Line = Stock & { amount: string };
export type Mode = "assign" | "return";

export const amountSchema = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim().replace(",", "."))
  .pipe(
    z
      .string()
      .regex(/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/)
      .transform(Number)
      .pipe(z.number().positive().lt(1e11))
  );

export const transferSchema = z.object({
  technicianId: z.uuid(),
  installationId: z.uuid().optional(),
  reason: z.string().trim().optional(),
  reference: z.uuid(),
  items: z
    .array(z.object({ material_id: z.uuid(), quantity: amountSchema }))
    .min(1)
    .refine(
      (items) => new Set(items.map((i) => i.material_id)).size === items.length
    ),
});

export function lineError(line: Line) {
  const parsed = amountSchema.safeParse(line.amount);
  if (!parsed.success)
    return "Escribe una cantidad positiva con máximo tres decimales.";
  if (parsed.data > line.balance)
    return (
      "Solo hay " +
      formatQuantity(line.balance) +
      " " +
      line.unit +
      " disponibles."
    );
}

export function transferTotals(lines: Line[]) {
  const totals = new Map<string, number>();
  for (const line of lines) {
    const qty = amountSchema.parse(line.amount);
    totals.set(
      line.unit,
      (totals.get(line.unit) ?? 0) + Math.round(qty * 1000)
    );
  }
  return Array.from(
    totals,
    ([unit, value]) => formatQuantity(value / 1000) + " " + unit
  ).join(" · ");
}
export function addLine(lines: Line[], item: Stock) {
  if (lines.some((line) => line.id === item.id)) return lines;
  return [
    ...lines,
    {
      ...item,
      amount: item.balance >= 1 ? "1" : String(item.balance).replace(".", ","),
    },
  ];
}

const shortageSchema = z.object({
  id: z.uuid(),
  available: z.number(),
  unit: z.string(),
  code: z.string(),
});
export type Shortage = z.infer<typeof shortageSchema>;
export function parseShortage(detail: string) {
  try {
    return shortageSchema.safeParse(JSON.parse(detail)).data;
  } catch {
    return undefined;
  }
}
