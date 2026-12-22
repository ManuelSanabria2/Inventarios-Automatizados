"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function DashboardError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Inicio">
      <ErrorState
        message="No se pudo cargar el resumen del inventario."
        onRetry={retry}
      />
    </AppShell>
  );
}
