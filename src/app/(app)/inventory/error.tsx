"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function InventoryError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Bodega principal" activeHref="/materials">
      <ErrorState message="No se pudo consultar la bodega." onRetry={retry} />
    </AppShell>
  );
}
