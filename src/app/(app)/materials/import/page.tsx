import Link from "next/link";
import { AppShell } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { CatalogImport } from "./catalog-import";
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
