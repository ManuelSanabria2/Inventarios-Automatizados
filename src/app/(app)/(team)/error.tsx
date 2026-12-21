"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function TeamError({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Equipo" activeHref="/technicians">
      <ErrorState
        message="No se pudo cargar la lista. Comprueba tu conexión."
        onRetry={retry}
      />
    </AppShell>
  );
}
