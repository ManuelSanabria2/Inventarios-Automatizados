import Link from "next/link";
import { AppShell } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import dynamic from "next/dynamic";

const StockImport = dynamic(() =>
  import("./stock-import").then((mod) => mod.StockImport)
, {
  loading: () => <p>Cargando importador de ingresos…</p>,
});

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
