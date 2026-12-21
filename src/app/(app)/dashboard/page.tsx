import { requireUser } from "@/lib/auth/session";
import { getOrganization } from "@/lib/org-settings";
import { AppShell, Card } from "@/components/ui";
export default async function Dashboard() {
  const { profile } = await requireUser();
  const org = await getOrganization();
  return (
    <AppShell title="Inicio">
      <Card className="p-6 sm:p-8 wrap-anywhere">
        <p className="text-sm font-semibold text-primary">{org.name}</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">
          Hola, {profile.full_name}
        </h2>
      </Card>
    </AppShell>
  );
}
