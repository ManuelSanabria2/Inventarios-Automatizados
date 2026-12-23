import Link from "next/link";
import { AppShell } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import dynamic from "next/dynamic";

const CatalogImport = dynamic(() =>
  import("./catalog-import").then((mod) => mod.CatalogImport)
, {
  loading: () => <p>Cargando importador de catálogo…</p>,
});

export default async function ImportPage() {
  await requireUser();
  return (
    <AppShell title="Importar catálogo">
      <Link
        href="/materials"
        className="inline-flex min-h-11 items-center text-primary font-medium text-sm"
      >
        ← Volver al catálogo
      </Link>
      <CatalogImport />
    </AppShell>
  );
}
