import Link from "next/link";
import { AppShell } from "@/components/ui";
import { warehouseChoices, materialChoices } from "@/lib/inventory";
import { AdjustForm } from "./form";
export default async function Adjust() {
  const [warehouses, materials] = await Promise.all([
    warehouseChoices(),
    materialChoices(true),
  ]);
  return (
    <AppShell
      title="Ajustar inventario"
      actions={
        <Link
          href="/inventory"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary"
        >
          Inventario
        </Link>
      }
    >
      <div className="mx-auto max-w-xl">
        <AdjustForm warehouses={warehouses} materials={materials} />
      </div>
    </AppShell>
  );
}
