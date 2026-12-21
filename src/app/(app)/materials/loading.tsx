import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Materiales">
      <div className="space-y-4" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </div>
    </AppShell>
  );
}
