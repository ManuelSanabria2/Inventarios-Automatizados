import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Hojas">
      <div aria-busy="true" className="space-y-3">
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-36 w-full" />
        ))}
      </div>
    </AppShell>
  );
}
