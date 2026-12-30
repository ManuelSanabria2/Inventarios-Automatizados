import { Suspense, type ReactNode } from "react";
import { Card } from "@/components/ui";
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <p className="mb-6 text-center font-display text-2xl font-semibold">
          Gestión de inventarios
        </p>
        <Card className="p-5 sm:p-8">
          <Suspense fallback={<p role="status">Verificando tu sesión…</p>}>
            {children}
          </Suspense>
        </Card>
      </div>
    </main>
  );
}
