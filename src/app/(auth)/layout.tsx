import { Suspense, type ReactNode } from "react";
import { CubeIcon } from "@/components/ui/icons";
import { Card } from "@/components/ui";
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10 bg-[radial-gradient(ellipse_at_top,var(--color-surface-muted),transparent_75%)]">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3 font-semibold tracking-tight">
          <span className="rounded-xl bg-primary text-primary-foreground p-2.5">
            <CubeIcon className="size-6" />
          </span>
          inv-contratista
        </div>
        <Card className="p-5 sm:p-8 shadow-sm">
          <Suspense fallback={<p role="status">Verificando tu sesión…</p>}>
            {children}
          </Suspense>
        </Card>
      </div>
    </main>
  );
}
