import { readingFailure } from "@/lib/ai/reading-messages";
import { signedUrlSeconds, bucket } from "@/lib/domain/sheet-files";
import { RetryReading } from "../retry";
import { Reupload } from "../reupload";
import { ObserveProcessing } from "@/components/domain/sheet-activity";
import { statusLabel, isStuck } from "../status";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AppShell, Badge, Card, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { readPages } from "@/lib/read-pages";
import { localTime, signed } from "@/lib/domain/inventory";
import type { Tables } from "@/lib/types/database";

import { formatQuantity } from "@/lib/domain/materials";
import { VoidSheet } from "./void-sheet";

const alert = z.object({
  code: z.string(),
  message: z.string(),
  severity: z.enum(["warning", "error"]),
  lineId: z.string().optional(),
});
const snapshotSchema = z.object({
  alerts: z.array(alert),
  lineNumbers: z.record(z.string(), z.number()).optional(),
  acknowledgedErrors: z.boolean().optional(),
  acknowledged: z.boolean().optional(),
  forceNegative: z.boolean().optional(),
  EXCEEDS_TECHNICIAN_STOCK: z.array(z.unknown()).optional(),
});

function SavedAlerts({ snapshot }: { snapshot: unknown }) {
  const { data } = snapshotSchema.safeParse(snapshot);
  return (
    <Card className="space-y-3 p-4 text-sm">
      <h2 className="text-base font-semibold">Alertas al confirmar</h2>
      {!data ? (
        <p>Esta hoja no tiene un registro detallado de alertas.</p>
      ) : (
        <>
          {!data.alerts.length && <p>Sin alertas al confirmar.</p>}
          {data.alerts.map((a, i) => {
            const num = a.lineId && data.lineNumbers?.[a.lineId];
            return (
              <div key={i} className="space-y-1">
                <Badge variant={a.severity}>
                  {a.severity === "error" ? "Error" : "Aviso"} ·{" "}
                  {num ? "Línea " + num : "Hoja"}
                </Badge>
                <p>{a.message}</p>
              </div>
            );
          })}
          {(data.acknowledgedErrors || data.acknowledged) && (
            <p className="font-medium">
              Se reconocieron los errores al confirmar.
            </p>
          )}
          {(data.forceNegative || !!data.EXCEEDS_TECHNICIAN_STOCK?.length) && (
            <p className="font-medium">Se autorizó el saldo negativo.</p>
          )}
        </>
      )}
    </Card>
  );
}

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ already?: string }>;
};
async function SheetDetails({ params, searchParams }: Props) {
  const { orgId } = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const { data: sheet, error } = await db
    .from("sheets")
    .select(
      "review_version,replaced_by,extraction_started_at,created_at,extraction_error,validation_snapshot,original_filename,sheet_date,confirmed_at,voided_at,void_reason,status,processing_requested_at,storage_path"
    )
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("No se pudo consultar la hoja.");
  if (!sheet) notFound();
  const stuck = isStuck(
    sheet.status,
    sheet.extraction_started_at,
    sheet.created_at
  );
  const confirmed = sheet.status === "confirmed";
  const voided = sheet.status === "voided";
  const already = confirmed && (await searchParams).already === "1";
  const [summary, next, rows] = await Promise.all([
    confirmed
      ? readPages<Tables<"sheet_consumption_summary">>((start, end) =>
          db
            .from("sheet_consumption_summary")
            .select("*")
            .eq("org_id", orgId)
            .eq("sheet_id", id)
            .order("code")
            .range(start, end)
        )
      : [],
    confirmed
      ? db
          .from("sheets")
          .select("id")
          .eq("org_id", orgId)
          .eq("status", "ready_for_review")
          .order("created_at")
          .order("id")
          .limit(1)
          .maybeSingle()
      : null,
    readPages<Tables<"movement_history">>((start, end) =>
      db
        .from("movement_history")
        .select("*")
        .eq("org_id", orgId)
        .eq("sheet_id", id)
        .order("created_at")
        .order("material_code")
        .range(start, end)
    ),
  ]);
  const { data: signedFile } = sheet.storage_path.startsWith(
    orgId + "/" + id + "/"
  )
    ? await db.storage
        .from(bucket)
        .createSignedUrl(sheet.storage_path, signedUrlSeconds)
    : { data: null };
  const { data: overview } = await db
    .from("sheet_overview")
    .select("technician_name,installation_name")
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  const first = overview ?? rows[0];
  return (
    <div className="mx-auto max-w-2xl space-y-4 wrap-anywhere">
      <Link
        className="inline-flex min-h-11 items-center font-medium text-primary"
        href="/sheets"
      >
        ← Hojas
      </Link>
      {confirmed && (
        <Card className="overflow-hidden">
          <div className="space-y-1 p-4">
            <Badge variant="ok">
              {already
                ? "Esta hoja ya estaba confirmada"
                : "Consumo confirmado"}
            </Badge>
            <h2 className="font-semibold">
              {first?.technician_name} · {sheet.original_filename}
            </h2>
            <p className="text-sm text-foreground-muted">
              {first?.installation_name ?? "Sin instalación"} ·{" "}
              {sheet.confirmed_at && localTime(sheet.confirmed_at)}
            </p>
          </div>
          <div className="divide-y divide-border-subtle border-y border-border-subtle text-sm tabular-nums">
            <div className="grid grid-cols-[1fr_5rem_5rem] gap-2 bg-surface-muted px-4 py-2 text-right text-xs font-semibold">
              <span className="text-left">Material</span>
              <span>Consumo</span>
              <span>Saldo actual</span>
            </div>
            {summary.map((m) => (
              <div
                key={m.material_id}
                className="grid grid-cols-[1fr_5rem_5rem] items-center gap-2 px-4 py-3 text-right"
              >
                <span className="text-left">
                  <span className="code-label">{m.code}</span>
                  {m.name}
                </span>
                <span>
                  {m.consumed === null ? "—" : formatQuantity(m.consumed)}{" "}
                  {m.unit}
                </span>
                <strong className={(m.balance ?? 0) < 0 ? "text-error" : ""}>
                  {m.balance === null ? "—" : formatQuantity(m.balance)}{" "}
                  {m.unit}
                </strong>
              </div>
            ))}
          </div>
          <div className="space-y-2 p-4 text-center text-sm">
            {next?.data ? (
              <Link
                href={"/sheets/" + next.data.id + "/review"}
                className="flex min-h-11 items-center justify-center rounded-lg glass-button-primary px-3 font-medium"
              >
                Siguiente hoja por revisar
              </Link>
            ) : (
              <p className="text-foreground-muted">
                {next?.error
                  ? "No se pudo consultar la siguiente hoja."
                  : "No quedan hojas por revisar."}
              </p>
            )}
            <a
              href="#movimientos"
              className="flex min-h-11 items-center justify-center rounded-lg border border-border font-medium text-primary"
            >
              Ver movimientos
            </a>
          </div>
        </Card>
      )}
      {voided && (
        <Card className="space-y-2 p-4">
          <Badge>Anulada</Badge>
          <h2 className="font-sans text-base text-foreground font-semibold">
            {sheet.original_filename}
          </h2>
          <p>Motivo de anulación · {sheet.void_reason}</p>
          <p className="text-sm">
            El consumo se devolvió a la bodega del técnico. Para corregir la
            hoja,{" "}
            <Link
              href="/sheets/new"
              className="font-medium text-primary underline"
            >
              vuelve a subirla
            </Link>
            .
          </p>
        </Card>
      )}
      {(confirmed || voided) && (
        <SavedAlerts snapshot={sheet.validation_snapshot} />
      )}
      <Card className="space-y-2 p-4">
        {confirmed || voided ? (
          <h2 className="font-semibold">Documento y líneas</h2>
        ) : (
          <>
            <h2 className="font-sans text-base text-foreground font-semibold">
              {sheet.original_filename}
            </h2>
            <p>{statusLabel(sheet.status, sheet.processing_requested_at)}</p>
          </>
        )}
        {sheet.status === "processing" && <ObserveProcessing ids={[id]} />}
        {sheet.replaced_by && (
          <Link
            href={"/sheets/" + sheet.replaced_by}
            className="block py-3 text-primary"
          >
            Ver hoja nueva
          </Link>
        )}
        {(sheet.status === "failed" ||
          sheet.status === "uploaded" ||
          stuck) && (
          <>
            <p role="status">
              {stuck
                ? "La lectura está atascada. Puedes reintentarla."
                : sheet.status === "failed"
                  ? readingFailure(sheet.extraction_error)
                  : "La hoja está guardada. Inicia la lectura para continuar."}
            </p>
            <RetryReading id={id} uploaded={sheet.status === "uploaded"} />
            <Reupload id={id} version={sheet.review_version} />
          </>
        )}
        {["ready_for_review", "confirmed", "voided", "discarded"].includes(
          sheet.status
        ) && (
          <Link
            href={"/sheets/" + id + "/review"}
            className="flex min-h-11 items-center justify-center rounded-lg glass-button-primary px-4 font-medium"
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
        {sheet.sheet_date && (
          <p>
            Fecha de la hoja ·{" "}
            {sheet.sheet_date.slice(0, 10).split("-").reverse().join("/")}
          </p>
        )}
        {first && !confirmed && (
          <p>
            {first.technician_name} ·{" "}
            {first.installation_name ?? "Sin instalación"}
          </p>
        )}
        {!confirmed && sheet.confirmed_at && (
          <p>Confirmada el {localTime(sheet.confirmed_at)}</p>
        )}
        {sheet.voided_at && <p>Anulada el {localTime(sheet.voided_at)}</p>}
      </Card>
      <h2 id="movimientos" className="scroll-mt-20 font-semibold">
        Consumos y anulaciones
      </h2>
      <Card className="divide-y divide-border-subtle">
        {rows.map((row) => (
          <div className="flex justify-between gap-3 p-4" key={row.id}>
            <span>
              {row.material_code} · {row.material_name}
              <span className="block text-sm text-foreground-muted">
                {row.movement_type === "consumption" ? "Consumo" : "Anulación"}{" "}
                · {localTime(row.created_at)} · {row.author_name ?? "Usuario"}
              </span>
            </span>
            <strong>
              {signed(row.quantity)} {row.unit}
            </strong>
          </div>
        ))}
        {!rows.length && <p className="p-4">Sin movimientos registrados.</p>}
      </Card>
      {confirmed && (
        <VoidSheet
          id={id}
          filename={sheet.original_filename}
          technician={first?.technician_name ?? "este técnico"}
        />
      )}
    </div>
  );
}
export default function SheetPage(props: Props) {
  return (
    <AppShell title="Detalle de hoja">
      <Suspense fallback={<Skeleton className="h-44" />}>
        <SheetDetails {...props} />
      </Suspense>
    </AppShell>
  );
}
