import { z } from "zod";
import type { Database } from "@/lib/types/database";

const required = (message: string) => z.string().trim().min(1, message);
const optional = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);

export const technicianSchema = z.object({
  full_name: required("Escribe el nombre del técnico."),
  phone: optional.refine(
    (value) => !value || (/^\+?[\d ()-]+$/.test(value) && /\d/.test(value)),
    "Revisa el número de teléfono."
  ),
});

export const installationSchema = z.object({
  code: required("Escribe el código de la instalación."),
  name: required("Escribe el nombre de la instalación."),
  address: optional,
});

export const recordId = z.uuid("El registro no es válido.");
export const statusChangeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("technician"),
    id: recordId,
    active: z.boolean(),
    acknowledged: z.boolean(),
  }),
  z.object({
    kind: z.literal("installation"),
    id: recordId,
    status: z.enum(["open", "closed"]),
  }),
]);
export type StatusChange = z.infer<typeof statusChangeSchema>;
export type Technician = Omit<
  Database["public"]["Views"]["technician_overview"]["Row"],
  "org_id"
>;
export type Installation = Pick<
  Database["public"]["Tables"]["installations"]["Row"],
  "id" | "name" | "code" | "address" | "status"
>;

export function technicianOptions(items: readonly Technician[]) {
  return items
    .filter((t) => t.is_active || t.item_count > 0)
    .map((t) => ({
      value: t.id,
      label: t.is_active ? t.full_name : t.full_name + " · Inactivo con saldo",
      hint: [t.phone, t.has_negative ? "Saldo negativo" : null]
        .filter(Boolean)
        .join(" · "),
    }));
}

export function installationOptions(items: readonly Installation[]) {
  return items
    .filter((i) => i.status === "open")
    .map((i) => ({
      value: i.id,
      label: i.code + " · " + i.name,
      hint: i.address ?? undefined,
    }));
}

export function searchText(text: string) {
  return text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
export function matchesInstallation(
  item: Installation,
  query: string,
  status: string
) {
  return (
    (!status || item.status === status) &&
    searchText([item.code, item.name, item.address].join(" ")).includes(
      searchText(query)
    )
  );
}
