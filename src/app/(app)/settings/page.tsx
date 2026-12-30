import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getOrganization, getOrgSettings } from "@/lib/org-settings";
import { AppShell } from "@/components/ui";
import { LogoutButton } from "@/components/domain/logout-button";
import { SettingsForm } from "./settings-form";
export default async function SettingsPage() {
  const [{ profile }, org, settings] = await Promise.all([
    requireUser(),
    getOrganization(),
    getOrgSettings(),
  ]);
  return (
    <AppShell title="Ajustes">
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/reports"
          className="flex min-h-11 items-center justify-between md:hidden gap-3 rounded-xl border border-border-subtle glass-card p-4 hover:border-primary"
        >
          <span>
            <span className="block font-semibold text-primary">Reportes</span>
            <span className="text-sm text-foreground-muted">
              Consulta consumos, inventario y hojas. Descarga los resultados en
              Excel.
            </span>
          </span>
          <span aria-hidden="true" className="text-primary">
            →
          </span>
        </Link>
        <Link
          href="/rules"
          className="flex min-h-11 items-center justify-between md:hidden gap-3 rounded-xl border border-border-subtle glass-card p-4 hover:border-primary"
        >
          <span>
            <span className="block font-semibold text-primary">
              Reglas de materiales
            </span>
            <span className="text-sm text-foreground-muted">
              Define qué materiales deben aparecer juntos en una hoja.
            </span>
          </span>
          <span aria-hidden="true" className="text-primary">
            →
          </span>
        </Link>
        <SettingsForm
          initial={{
            company: org.name,
            fullName: profile.full_name,
            ...settings,
          }}
        />
        <div className="border-t border-border-subtle pt-5">
          <LogoutButton />
        </div>
      </div>
    </AppShell>
  );
}
