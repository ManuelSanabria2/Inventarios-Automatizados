import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Equipo" activeHref="/technicians">
      <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
        {[1, 2, 3, 4].map((id) => (
          <Skeleton key={id} className="h-48 w-full" />
        ))}
      </div>
    </AppShell>
  );
}
