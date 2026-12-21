"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function InventoryError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Inventario" activeHref="/materials">
      <ErrorState message="No se pudo cargar el inventario." onRetry={retry} />
    </AppShell>
  );
}
