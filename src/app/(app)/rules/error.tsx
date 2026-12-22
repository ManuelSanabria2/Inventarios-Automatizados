"use client";
import { AppShell, ErrorState } from "@/components/ui";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <AppShell title="Reglas de materiales" activeHref="/settings">
      <ErrorState
        message="No se pudieron cargar las reglas. Revisa tu conexión."
        onRetry={retry}
      />
    </AppShell>
  );
}
