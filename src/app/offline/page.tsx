import Link from "next/link";
import { Button } from "@/components/ui/button";
import { RefreshCwIcon } from "@/components/ui/icons";

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-md px-6 py-12 text-center sm:py-16">
      <div className="inline-flex items-center justify-center min-h-16 w-16 rounded-full bg-surface-muted text-primary mb-4">
        <RefreshCwIcon className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-semibold text-foreground">Sin conexión</h1>
      <p className="mt-2 text-sm text-foreground-muted max-w-xs mx-auto">
        No hay conexión a internet. Puedes seguir navegando por las páginas que
        ya abriste, pero las subidas y acciones que requieren internet quedarán
        en espera hasta que regreses.
      </p>
      <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button
          onClick={() => {
            if ("serviceWorker" in navigator) {
              navigator.serviceWorker.getRegistrations().then((regs) => {
                for (const reg of regs) reg.update();
              });
            }
            window.location.reload();
          }}
        >
          Intentar de nuevo
        </Button>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-input bg-transparent px-4 py-2 text-sm font-medium text-primary shadow-sm hover:bg-accent hover:text-accent-foreground"
        >
          Ir a Inicio
        </Link>
      </div>
    </div>
  );
}
