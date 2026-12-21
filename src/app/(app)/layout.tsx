import { Suspense, type ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";
async function Protected({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <p className="p-6" role="status">
          Verificando tu sesión…
        </p>
      }
    >
      <Protected>{children}</Protected>
    </Suspense>
  );
}
