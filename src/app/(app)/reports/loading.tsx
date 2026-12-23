import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Reportes" activeHref="/settings">
      <div className="space-y-4" role="status">
        <span className="sr-only">Cargando reporte…</span>
        <Skeleton className="h-48 w-full" />
        {[1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-28 w-full" />
        ))}
      </div>
    </AppShell>
  );
}
