import Image from "next/image";
import Link from "next/link";
import { AppShell, Badge, Card, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  pageSize,
  buildMaterialFilter,
  type SearchParams,
} from "@/lib/domain/materials";
import { localTime } from "@/lib/domain/inventory";
import { bucket, thumbnailPath } from "@/lib/domain/sheet-files";
import { RetryReading } from "./retry";
import { isStuck, statusLabel } from "./status";
import { RefreshSheets } from "./refresh";
const tabs = [
  { id: "review", label: "Por revisar", states: ["ready_for_review"] },
  { id: "processing", label: "Procesando", states: ["uploaded", "processing"] },
  { id: "failed", label: "Con error", states: ["failed"] },
  { id: "confirmed", label: "Confirmadas", states: ["confirmed"] },
  { id: "all", label: "Todas", states: [] },
];
const link =
  "inline-flex min-h-11 items-center font-medium text-sm text-primary";
export default async function Sheets({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { orgId } = await requireUser();
  const params = await searchParams;
  const { page } = buildMaterialFilter(params);
  const tab =
    tabs.find((t) => t.id === params.tab) ?? tabs.find((t) => t.id === "all");
  if (!tab) throw new Error("Pestaña no disponible.");
  const start = (page - 1) * pageSize;
  const db = await createClient();
  const request = db
    .from("sheet_overview")
    .select("*", { count: "exact" })
    .eq("org_id", orgId);
  if (tab.states.length) request.in("status", tab.states);
  const { data, error, count } = await request
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + pageSize - 1);
  if (error) throw new Error("No se pudieron consultar las hojas.");
  const previews = new Map<string, string>();
  if (data.length) {
    const paths = data.map((sheet) => thumbnailPath(orgId, sheet.id));
    const signed = await db.storage.from(bucket).createSignedUrls(paths, 600);
    for (const entry of signed.data ?? [])
      if (entry.path && entry.signedUrl)
        previews.set(entry.path, entry.signedUrl);
  }
  const href = (n: number) => ({
    pathname: "/sheets",
    query: { tab: tab.id, page: n },
  });
  const total = count ?? 0;
  return (
    <AppShell
      title="Hojas"
      actions={
        <Link
          href="/sheets/new"
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
        >
          Subir hojas
        </Link>
      }
    >
      <div className="space-y-4">
        <nav
          aria-label="Estado de las hojas"
          className="flex flex-wrap gap-1 rounded-xl border border-border-subtle bg-surface-muted p-1"
        >
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={"/sheets?tab=" + t.id}
              aria-current={t === tab ? "page" : undefined}
              className={
                "inline-flex min-h-11 flex-auto items-center justify-center rounded-lg px-2 text-sm font-medium " +
                (t === tab
                  ? "bg-surface text-primary shadow-sm"
                  : "text-foreground-muted")
              }
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <RefreshSheets
          active={data.some((row) => row.status === "processing")}
        />
        <p className="text-sm text-foreground-muted">
          {total === 1 ? "1 hoja" : total + " hojas"}
        </p>
        {!data.length ? (
          <EmptyState
            title="Sin hojas en esta vista"
            action={
              <Link
                className={link}
                href={tab.id === "all" ? "/sheets/new" : "/sheets?tab=all"}
              >
                {tab.id === "all"
                  ? "Subir la primera hoja"
                  : "Ver todas las hojas"}
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.map((row) => {
              const preview = previews.get(thumbnailPath(orgId, row.id));
              const stuck = isStuck(
                row.status,
                row.extraction_started_at,
                row.created_at
              );
              const state = stuck
                ? "⚠ Atascada"
                : statusLabel(row.status, row.processing_requested_at);
              return (
                <Card
                  key={row.id}
                  className="space-y-3 p-4 hover:border-primary"
                >
                  <Link
                    href={"/sheets/" + row.id}
                    className="flex items-start gap-3"
                  >
                    {preview ? (
                      <Image
                        unoptimized
                        src={preview}
                        width={72}
                        height={96}
                        className="h-24 w-[72px] shrink-0 rounded-lg bg-surface-muted object-contain"
                        alt={"Miniatura de " + row.original_filename}
                      />
                    ) : (
                      <span className="grid h-24 w-[72px] shrink-0 place-items-center rounded-lg bg-surface-muted text-sm">
                        {row.mime_type === "application/pdf" ? "PDF" : "Imagen"}
                      </span>
                    )}
                    <div className="min-w-0 flex-1 space-y-1 text-sm wrap-anywhere">
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          variant={
                            row.status === "failed" || stuck
                              ? "error"
                              : row.status === "confirmed"
                                ? "ok"
                                : row.status === "ready_for_review"
                                  ? "warning"
                                  : "neutral"
                          }
                        >
                          {state}
                        </Badge>
                        {row.alert_count !== null && (
                          <Badge
                            variant={row.alert_count ? "warning" : "neutral"}
                          >
                            {row.alert_count === 1
                              ? "1 alerta"
                              : row.alert_count + " alertas"}
                          </Badge>
                        )}
                      </div>
                      <h2 className="font-semibold text-base">
                        {row.technician_name}
                      </h2>
                      <p>
                        {row.installation_code
                          ? row.installation_code +
                            " · " +
                            row.installation_name
                          : "Sin instalación"}
                      </p>
                      <p className="text-foreground-muted">
                        {row.sheet_date
                          ? row.sheet_date.split("-").reverse().join("/")
                          : "Sin fecha"}{" "}
                        · {row.original_filename}
                      </p>
                      <p className="text-xs text-foreground-muted">
                        Subida el {localTime(row.created_at)}
                      </p>
                    </div>
                  </Link>
                  {(stuck ||
                    row.status === "failed" ||
                    row.status === "uploaded") && (
                    <div className="space-y-2 border-t border-border-subtle pt-3">
                      {stuck && (
                        <p className="text-sm text-error">
                          La lectura lleva más de cinco minutos. Puedes volver a
                          intentarlo.
                        </p>
                      )}
                      {row.status === "failed" && (
                        <p className="text-sm text-error">
                          {row.extraction_error || "No se pudo leer esta hoja."}
                        </p>
                      )}
                      <RetryReading
                        id={row.id}
                        uploaded={row.status === "uploaded"}
                      />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
        {total > pageSize && (
          <nav className="flex justify-between items-center">
            {page > 1 ? (
              <Link href={href(page - 1)} className={link}>
                Anterior
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm">
              Página {page} de {Math.ceil(total / pageSize)}
            </span>
            {start + pageSize < total ? (
              <Link href={href(page + 1)} className={link}>
                Siguiente
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </AppShell>
  );
}
