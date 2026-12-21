import Link from "next/link";
import { AppShell } from "@/components/ui";
import { getTechnicians, getInstallations } from "@/lib/team";
import type { Mode } from "@/lib/domain/transfers";
import { TransferForm } from "./form";
import { loadStock } from "./actions";

export async function TransferPage({ mode }: { mode: Mode }) {
  const [technicians, installations, stock] = await Promise.all([
    getTechnicians(),
    getInstallations(),
    mode === "assign" ? loadStock() : null,
  ]);
  if (stock && !stock.ok) throw new Error(stock.error.message);
  return (
    <AppShell
      activeHref="/materials"
      title={mode === "assign" ? "Asignar material" : "Recibir devolución"}
      subtitle={
        mode === "assign"
          ? "Bodega principal → Técnico"
          : "Técnico → Bodega principal"
      }
    >
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          href="/inventory"
          className="inline-flex min-h-11 items-center font-medium text-sm text-primary"
        >
          ← Bodega principal
        </Link>
        <TransferForm
          mode={mode}
          technicians={technicians}
          installations={installations}
          initialStock={stock?.data ?? []}
        />
      </div>
    </AppShell>
  );
}
