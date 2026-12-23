"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function ReportsError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Reportes" activeHref="/settings">
      <ErrorState
        message="No pudimos cargar este reporte. Revisa tu conexión e inténtalo de nuevo."
        onRetry={retry}
      />
    </AppShell>
  );
}
