import { Suspense, type ReactNode } from "react";
import { getPublicEnv } from "@/lib/env.public";
import { SheetActivity } from "@/components/domain/sheet-activity";
import { requireUser } from "@/lib/auth/session";
async function Protected({ children }: { children: ReactNode }) {
  const { orgId } = await requireUser();
  return (
    <SheetActivity
      key={orgId}
      orgId={orgId}
      maxMb={getPublicEnv().MAX_UPLOAD_MB}
    >
      {children}
    </SheetActivity>
  );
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
