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
