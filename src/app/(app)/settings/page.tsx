import { LogoutButton } from "@/components/domain/logout-button";
import { AppShell } from "@/components/ui";

export default function SettingsPage() {
  return (
    <AppShell title="Más">
      <LogoutButton />
    </AppShell>
  );
}
