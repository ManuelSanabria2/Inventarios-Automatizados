import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Bodega principal" activeHref="/materials">
      <div aria-busy="true" className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </AppShell>
  );
}
