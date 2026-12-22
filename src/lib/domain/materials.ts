import { z } from "zod";
import type { Tables } from "@/lib/types/database";

export type Material = Pick<
  Tables<"materials">,
  | "id"
  | "code"
  | "name"
  | "unit"
  | "category"
  | "min_stock"
  | "max_reasonable_qty"
  | "is_active"
>;
export type CatalogItem = Material & { main_balance: number };
export type Alias = Pick<Tables<"material_aliases">, "id" | "alias" | "source">;

export const units = ["und", "m", "kg", "rollo", "caja", "par", "galón"];
const text = (message: string) =>
  z.string({ error: message }).trim().min(1, message);
const quantity = z.preprocess(
  (value) => {
    if (value == null) return null;
    if (typeof value !== "string") return value;
    const clean = value.trim().replace(",", ".");
    if (!clean) return null;
    return /^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(clean)
      ? Number(clean)
      : NaN;
  },
  z
    .number({
      error: "Usa un número positivo o cero con máximo tres decimales.",
    })
    .nonnegative("La cantidad no puede ser negativa.")
    .lt(1e11, "La cantidad es demasiado grande.")
    .multipleOf(0.001, "Usa máximo tres decimales.")
    .nullable()
);
export const materialSchema = z.object({
  code: text("Escribe el código."),
  name: text("Escribe el nombre del material."),
  unit: text("Indica la unidad de medida."),
  category: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null),
  min_stock: quantity,
  max_reasonable_qty: quantity.refine(
    (value) => value === null || value > 0,
    "La cantidad máxima debe ser mayor que cero."
  ),
});
export const aliasSchema = z.object({
  materialId: z.uuid(),
  alias: text("Escribe un alias."),
});
export const statusSchema = z.object({
  materialId: z.uuid(),
  active: z.boolean(),
});
export const removeAliasSchema = z.object({
  materialId: z.uuid(),
  aliasId: z.uuid(),
});

export type SearchParams = Record<string, string | string[] | undefined>;
export const pageSize = 20;
export function buildMaterialFilter(params: SearchParams) {
  const single = (value: SearchParams[string]) =>
    typeof value === "string" ? value.trim() : "";
  const status = single(params.status);
  const page = Number(single(params.page));
  const current =
    Number.isSafeInteger(page) &&
    page > 0 &&
    page <= Math.floor(Number.MAX_SAFE_INTEGER / pageSize)
      ? page
      : 1;
  return {
    page: current,
    args: {
      p_search: single(params.q),
      p_category: single(params.category),
      ...(status === "active" || status === "inactive"
        ? { p_active: status === "active" }
        : {}),
    },
  };
}
const quantityFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 3,
});
export function formatQuantity(qty: number) {
  return quantityFormatter.format(qty);
}
