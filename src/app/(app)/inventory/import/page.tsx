import Link from "next/link";
import { AppShell } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { StockImport } from "./stock-import";

export default async function Page() {
  await requireUser();
  return (
    <AppShell
      activeHref="/materials"
      title="Importar ingresos"
      subtitle="Bodega principal"
    >
      <Link
        className="inline-flex items-center min-h-11 text-primary text-sm font-medium"
        href="/inventory"
      >
        ← Bodega principal
      </Link>
      <StockImport />
    </AppShell>
  );
}
