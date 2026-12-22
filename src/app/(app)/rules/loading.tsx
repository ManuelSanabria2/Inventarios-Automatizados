import { AppShell, Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <AppShell title="Reglas de materiales" activeHref="/settings">
      <div aria-busy="true" className="space-y-3">
        {[1, 2, 3].map((id) => (
          <Skeleton key={id} className="h-40 w-full" />
        ))}
      </div>
    </AppShell>
  );
}
