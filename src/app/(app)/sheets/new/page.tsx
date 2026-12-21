import Link from "next/link";
import { AppShell } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getTechnicians, getInstallations } from "@/lib/team";
import { getPublicEnv } from "@/lib/env.public";
import { bogotaDate } from "@/lib/domain/sheet-files";
import { UploadForm } from "./upload-form";

export default async function NewSheet() {
  const { orgId } = await requireUser();
  const [technicians, installations] = await Promise.all([
    getTechnicians(),
    getInstallations(),
  ]);
  return (
    <AppShell
      title="Subir hojas"
      actions={
        <Link
          className="inline-flex min-h-11 items-center text-primary text-sm font-medium"
          href="/sheets"
        >
          Ver hojas
        </Link>
      }
    >
      <UploadForm
        orgId={orgId}
        maxMb={getPublicEnv().MAX_UPLOAD_MB}
        today={bogotaDate(new Date())}
        technicians={technicians}
        installations={installations}
      />
    </AppShell>
  );
}
