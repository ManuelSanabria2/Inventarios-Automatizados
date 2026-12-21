"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function SheetError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Hojas">
      <ErrorState
        message="No se pudieron consultar las hojas. Comprueba tu conexión."
        onRetry={retry}
      />
    </AppShell>
  );
}
