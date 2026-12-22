import { bucket } from "@/lib/domain/sheet-files";
import { statusLabel } from "../status";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AppShell, Card, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { readPages } from "@/lib/read-pages";
import { localTime, signed } from "@/lib/domain/inventory";
import type { Tables } from "@/lib/types/database";

async function SheetDetails({ params }: { params: Promise<{ id: string }> }) {
  const { orgId } = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const { data: sheet, error } = await db
    .from("sheets")
    .select(
      "original_filename,sheet_date,confirmed_at,voided_at,void_reason,status,processing_requested_at,storage_path"
    )
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("No se pudo consultar la hoja.");
  if (!sheet) notFound();
  const rows = await readPages<Tables<"movement_history">>((start, end) =>
    db
      .from("movement_history")
      .select("*")
      .eq("org_id", orgId)
      .eq("sheet_id", id)
      .order("created_at")
      .order("material_code")
      .range(start, end)
  );
  const { data: signedFile } = sheet.storage_path.startsWith(
    orgId + "/" + id + "/"
  )
    ? await db.storage.from(bucket).createSignedUrl(sheet.storage_path, 300)
    : { data: null };
  const { data: overview } = await db
    .from("sheet_overview")
    .select("technician_name,installation_name")
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  const first = overview ?? rows[0];
  return (
    <div className="space-y-4 wrap-anywhere">
      <Link
        className="inline-flex min-h-11 items-center font-medium text-primary"
        href="/sheets"
      >
        ← Hojas
      </Link>
      <Card className="space-y-2 p-4">
        <h2 className="font-semibold">{sheet.original_filename}</h2>
        <p>{statusLabel(sheet.status, sheet.processing_requested_at)}</p>
        {["ready_for_review", "confirmed", "voided", "discarded"].includes(
          sheet.status
        ) && (
          <Link
            href={"/sheets/" + id + "/review"}
            className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
          >
            {sheet.status === "ready_for_review"
              ? "Revisar hoja"
              : "Ver líneas y documento"}
          </Link>
        )}
        {signedFile?.signedUrl && (
          <a
            href={signedFile.signedUrl}
            rel="noopener noreferrer"
            target="_blank"
            className="inline-flex min-h-11 items-center text-primary font-medium"
          >
            Abrir archivo original ↗
          </a>
        )}
        {sheet.sheet_date && <p>Fecha de la hoja · {sheet.sheet_date}</p>}
        {first && (
          <p>
            {first.technician_name} ·{" "}
            {first.installation_name ?? "Sin instalación"}
          </p>
        )}
        {sheet.confirmed_at && (
          <p>Confirmada el {localTime(sheet.confirmed_at)}</p>
        )}
        {sheet.voided_at && (
          <p>
            Anulada el {localTime(sheet.voided_at)} · {sheet.void_reason}
          </p>
        )}
      </Card>
      <h2 className="font-semibold">Consumos y anulaciones</h2>
      <Card className="divide-y divide-border-subtle">
        {rows.map((row) => (
          <div className="flex justify-between gap-3 p-4" key={row.id}>
            <span>
              {row.material_code} · {row.material_name}
            </span>
            <strong>
              {signed(row.quantity)} {row.unit}
            </strong>
          </div>
        ))}
        {!rows.length && <p className="p-4">Sin movimientos registrados.</p>}
      </Card>
    </div>
  );
}
export default function SheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AppShell title="Detalle de hoja">
      <Suspense fallback={<Skeleton className="h-44" />}>
        <SheetDetails params={params} />
      </Suspense>
    </AppShell>
  );
}
