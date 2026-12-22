import Link from "next/link";

const transfer = [
  ["Asignar material", "/inventory/assign"],
  ["Recibir devolución", "/inventory/return"],
] as const;

const actions = {
  catalog: [
    ["Bodega principal", "/inventory"],
    ...transfer,
    ["Importar ingresos", "/inventory/import"],
  ],
  inventory: [
    ...transfer,
    ["Movimientos", "/inventory/movements"],
    ["Ajustar inventario", "/inventory/adjust"],
  ],
} as const;

export function InventoryActions({ page }: { page: keyof typeof actions }) {
  return (
    <nav
      aria-label="Operaciones"
      className="grid grid-cols-2 gap-2 lg:grid-cols-4"
    >
      {actions[page].map(([label, href]) => (
        <Link
          key={href}
          href={href}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface px-2 text-center text-sm font-medium hover:bg-surface-muted"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
