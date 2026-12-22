import { AppShell } from "@/components/ui";

export default function Loading() {
  return (
    <AppShell title="Inicio">
      <div role="status" className="space-y-4 motion-safe:animate-pulse">
        <span className="sr-only">Cargando inicio…</span>
        <div className="h-8 w-40 rounded-lg bg-border-subtle" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((key) => (
            <div key={key} className="h-28 rounded-xl bg-border-subtle" />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((key) => (
            <div
              key={key}
              className="h-20 rounded-xl bg-border-subtle sm:h-12"
            />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="space-y-6 rounded-xl border border-border-subtle bg-surface p-5"
            >
              <div className="h-6 w-2/3 rounded bg-border-subtle" />
              {[1, 2, 3, 4, 5].map((row) => (
                <div key={row} className="h-10 rounded bg-surface-muted" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
