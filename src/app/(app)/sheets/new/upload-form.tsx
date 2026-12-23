"use client";
import Link from "next/link";
import Image from "next/image";
import { useSheetActivity } from "@/components/domain/sheet-activity";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Input, EmptyState } from "@/components/ui";
import {
  InstallationSelect,
  TechnicianSelect,
} from "@/components/domain/team-selects";
import {
  technicianOptions,
  type Technician,
  type Installation,
} from "@/lib/domain/team";
import {
  accept,
  allowedTypes,
  retryUpload,
  sheetFields,
  UploadError,
} from "@/lib/domain/sheet-files";
import { useOnlineStatus } from "@/lib/connection";
import { prepare, type Prepared } from "./prepare";
import { uploadPrepared } from "./storage";
import { registerSheet, checkDuplicate } from "./actions";

type Entry = {
  id: string;
  filename: string;
  prepared?: Prepared;
  preview?: string;
  progress: number;
  message: string;
  duplicate?: string;
  error?: string;
  done?: boolean;
  registered?: boolean;
};
type Props = {
  orgId: string;
  today: string;
  maxMb: number;
  technicians: Technician[];
  installations: Installation[];
};

export function UploadForm({
  orgId,
  today,
  maxMb,
  technicians,
  installations,
}: Props) {
  const [technicianId, setTechnician] = useState("");
  const [installationId, setInstallation] = useState("");
  const [date, setDate] = useState(today);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [problem, setProblem] = useState("");
  const router = useRouter();
  const { watch } = useSheetActivity();
  const isOnline = useOnlineStatus();
  const busy = useRef(false);
  const urls = useRef(new Set<string>());
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const wasOnlineRef = useRef(isOnline);
  const queueRef = useRef(queue);
  const submitRef = useRef(submit);
  useEffect(() => {
    queueRef.current = queue;
    submitRef.current = submit;
  });
  const fields = sheetFields.safeParse({
    technicianId,
    installationId: installationId || undefined,
    date: date || undefined,
  });
  const disabled = reading || saving || !isOnline;
  const ready = queue.filter(
    (row) => row.prepared && !row.done && !row.duplicate && !row.error
  );
  useEffect(() => {
    const active = urls.current;
    return () => {
      for (const url of active) URL.revokeObjectURL(url);
      active.clear();
    };
  }, []);

  // Cuando regresa la conexión, reintenta las subidas que quedaron pendientes.
  useEffect(() => {
    const justReconnected = !wasOnlineRef.current && isOnline;
    wasOnlineRef.current = isOnline;
    if (!justReconnected) return;
    const pending = queueRef.current.filter(
      (row) => row.prepared && !row.done && !row.duplicate && !row.error
    );
    if (pending.length > 0) {
      submitRef.current(pending);
    }
  }, [isOnline]);
  function patch(id: string, changes: Partial<Entry>) {
    setQueue((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...changes } : row))
    );
  }
  function remove(row: Entry) {
    if (row.preview) {
      URL.revokeObjectURL(row.preview);
      urls.current.delete(row.preview);
    }
    setQueue((rows) => rows.filter((current) => current.id !== row.id));
  }
  async function choose(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length || busy.current) return;
    if (!crypto.randomUUID) {
      setProblem("Abre la aplicación con HTTPS para subir archivos.");
      return;
    }
    busy.current = true;
    setReading(true);
    setProblem("");
    try {
      // Procesar de una en una para liberar cada imagen antes de decodificar la siguiente.
      for (const file of files) {
        const id = crypto.randomUUID();
        setQueue((rows) => [
          ...rows,
          { id, filename: file.name, progress: 0, message: "Preparando…" },
        ]);
        try {
          const data = await prepare(file, maxMb);
          const preview = data.thumbnail
            ? URL.createObjectURL(data.thumbnail)
            : undefined;
          if (preview) urls.current.add(preview);
          patch(id, { prepared: data, preview, message: "Listo para subir" });
        } catch (e) {
          patch(id, {
            message: "",
            error:
              e instanceof UploadError
                ? e.message
                : "No se pudo leer el archivo. Elige otro.",
          });
        }
      }
    } finally {
      busy.current = false;
      setReading(false);
    }
  }
  async function submit(rows: Entry[], allowDuplicate = false) {
    if (!fields.success || !rows.length || busy.current) return;
    if (!isOnline) {
      setProblem(
        "Sin conexión: las subidas se reintentarán automáticamente al recuperar internet."
      );
      return;
    }
    busy.current = true;
    setSaving(true);
    setProblem("");
    const complete = new Set(
      queue.filter((row) => row.done).map((row) => row.id)
    );
    try {
      for (const row of rows) {
        const data = row.prepared;
        if (!data || row.done) continue;
        const id = row.id;
        let registered = !!row.registered;
        const update = (changes: Partial<Entry>) => patch(id, changes);
        update({
          error: undefined,
          duplicate: undefined,
          message: "Verificando…",
        });
        try {
          const duplicate = await retryUpload(
            async () => {
              if (!registered) {
                if (!allowDuplicate) {
                  const match = await checkDuplicate(data.hash, id);
                  if (!match.ok)
                    throw new UploadError(
                      match.error.message,
                      match.error.retryable
                    );
                  if (match.data) return match.data;
                }
                update({ message: "Subiendo…", progress: 0 });
                await uploadPrepared(orgId, id, data, (progress) =>
                  update({ progress })
                );
                update({ message: "Guardando hoja…", progress: 96 });
                const result = await registerSheet({
                  ...fields.data,
                  id,
                  filename: row.filename,
                  mime: data.mime,
                  size: data.body.size,
                  hash: data.hash,
                  allowDuplicate,
                });
                if (!result.ok)
                  throw new UploadError(
                    result.error.message,
                    result.error.retryable
                  );
                if (result.data.duplicate) return result.data.id;
                registered = true;
                setLocked(true);
                update({ registered: true, progress: 98 });
              }
              update({ message: "Solicitando lectura…" });
              const response = await fetch("/api/sheets/" + id + "/process", {
                method: "POST",
                redirect: "error",
              });
              // Si se perdió el 202, el intento anterior ya puede haber terminado.
              if (!response.ok && response.status !== 409)
                throw new UploadError(
                  response.status === 429
                    ? "Espera un minuto antes de reintentar la lectura."
                    : "La hoja se guardó. Reintenta la solicitud de lectura.",
                  response.status >= 500
                );
              watch([id]);
              return null;
            },
            (attempt) =>
              update({
                message:
                  "Conexión interrumpida. Reintento " + attempt + " de 3…",
              })
          );
          if (duplicate) {
            update({ duplicate, message: "", progress: 0 });
            continue;
          }
          complete.add(id);
          update({ done: true, progress: 100, message: "Hoja guardada" });
        } catch (e) {
          update({
            message: "",
            error:
              e instanceof UploadError
                ? e.message
                : registered
                  ? "Hoja guardada. Reintenta la solicitud de lectura."
                  : "No se pudo completar la subida. Revisa la conexión y reintenta.",
          });
        }
      }
      if (queue.every((row) => complete.has(row.id))) {
        router.replace("/sheets?tab=all");
        router.refresh();
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  if (!technicianOptions(technicians).length)
    return (
      <EmptyState
        title="Registra un técnico antes de subir hojas"
        action={
          <Link
            className="inline-flex min-h-11 items-center text-primary"
            href="/technicians"
          >
            Ir a Equipo
          </Link>
        }
      />
    );
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <OfflineBanner />
      {!isOnline && (
        <p className="text-sm text-foreground-muted text-center">
          Sin conexión: las subidas se reintentarán al recuperar internet.
        </p>
      )}
      <Card className="space-y-4 p-4">
        <TechnicianSelect
          required
          technicians={technicians}
          value={technicianId}
          onChange={setTechnician}
          disabled={saving || locked}
        />
        <InstallationSelect
          label="Instalación (opcional)"
          placeholder="Sin instalación"
          installations={installations}
          value={installationId}
          onChange={setInstallation}
          disabled={saving || locked}
        />
        <Input
          type="date"
          label="Fecha de la hoja (opcional)"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          disabled={saving || locked}
        />
      </Card>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Fotos y documentos</h2>
        <p className="text-sm text-foreground-muted">
          Cada archivo crea una hoja. Admite JPEG, PNG, WebP, HEIC y PDF de
          hasta {maxMb} MB por archivo.
        </p>
        <input
          type="file"
          hidden
          ref={camera}
          capture="environment"
          accept={allowedTypes.slice(0, 4).join(",")}
          onChange={(e) => void choose(e.target)}
        />
        <input
          type="file"
          hidden
          ref={picker}
          accept={accept}
          multiple
          onChange={(e) => void choose(e.target)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            disabled={disabled}
            onClick={() => camera.current?.click()}
          >
            Tomar foto
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => picker.current?.click()}
          >
            Elegir archivos
          </Button>
        </div>
        {reading && <p role="status">Preparando archivos…</p>}
        {problem && (
          <p role="alert" className="text-error">
            {problem}
          </p>
        )}
      </Card>
      {queue.map((row) => (
        <Card key={row.id} className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            {row.preview ? (
              <Image
                alt={"Vista previa de " + row.filename}
                src={row.preview}
                width={64}
                height={80}
                unoptimized
                className="h-20 w-16 shrink-0 rounded-lg bg-surface-muted object-contain"
              />
            ) : (
              <span className="grid h-20 w-16 shrink-0 place-items-center rounded-lg bg-surface-muted text-sm">
                {row.prepared ? "PDF" : "Archivo"}
              </span>
            )}
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold wrap-anywhere">{row.filename}</p>
              <p
                role="status"
                aria-live="polite"
                className="text-foreground-muted"
              >
                {row.message}
              </p>
              {row.prepared && (
                <progress
                  aria-label={"Progreso de " + row.filename}
                  value={row.progress}
                  max={100}
                  className="h-2 w-full accent-primary"
                />
              )}
            </div>
            {!row.registered && (
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => remove(row)}
              >
                Quitar
              </Button>
            )}
          </div>
          {row.duplicate && (
            <div className="space-y-2 text-sm" role="alert">
              <p>
                Este archivo ya está en tu organización. Si continúas, se creará
                otra hoja.
              </p>
              <Link
                href={"/sheets/" + row.duplicate}
                target="_blank"
                className="inline-flex min-h-11 items-center text-primary font-semibold"
              >
                Ver hoja existente ↗
              </Link>
              <Button
                className="w-full"
                variant="outline"
                disabled={disabled || !fields.success}
                onClick={() => submit([row], true)}
              >
                Subir de todos modos
              </Button>
            </div>
          )}
          {row.error && (
            <p role="alert" className="text-sm text-error">
              {row.error}
            </p>
          )}
          {row.error && row.prepared && (
            <Button
              variant="outline"
              disabled={disabled || !fields.success}
              onClick={() => submit([row])}
            >
              Reintentar
            </Button>
          )}
        </Card>
      ))}
      {queue.length > 0 && (
        <>
          {!fields.success && (
            <p className="text-sm text-foreground-muted">
              Selecciona un técnico y revisa la fecha antes de subir.
            </p>
          )}
          {ready.length > 0 && (
            <Button
              className="w-full"
              loading={saving}
              loadingText="Subiendo…"
              disabled={reading || !fields.success}
              onClick={() => submit(ready)}
            >
              {ready.length === 1
                ? "Subir 1 hoja"
                : "Subir " + ready.length + " hojas"}
            </Button>
          )}
          {queue.some((row) => row.done) && (
            <Link
              href="/sheets?tab=all"
              className="inline-flex min-h-11 items-center text-primary"
            >
              Ver hojas guardadas
            </Link>
          )}
        </>
      )}
    </div>
  );
}
