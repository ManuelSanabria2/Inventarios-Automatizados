import Link from "next/link";

const secondary = [
  ["Movimientos", "/inventory/movements"],
  ["Importar ingresos", "/inventory/import"],
  ["Ajustar", "/inventory/adjust"],
] as const;

const button =
  "flex min-h-11 items-center justify-center rounded-lg px-4 text-center text-sm font-medium";

export function InventoryActions() {
  return (
    <nav
      aria-label="Operaciones"
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
    >
      <div className="grid w-full grid-cols-2 gap-2 md:w-auto">
        <Link
          href="/inventory/assign"
          className={button + " glass-button-primary"}
        >
          Asignar material
        </Link>
        <Link href="/inventory/return" className={button + " glass-button"}>
          Recibir devolución
        </Link>
      </div>
      <div className="flex w-full flex-wrap justify-between md:w-auto md:gap-2">
        {secondary.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            className="justify-center rounded-lg px-2 text-sm font-medium text-primary hover:underline"
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
