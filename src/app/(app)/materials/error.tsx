"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function CatalogError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Materiales">
      <ErrorState
        message="No se pudo cargar el catálogo. Comprueba tu conexión."
        onRetry={retry}
      />
    </AppShell>
  );
}
