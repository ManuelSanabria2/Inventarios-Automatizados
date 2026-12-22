"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useSheetActivity } from "@/components/domain/sheet-activity";
import { accept, retryUpload, UploadError } from "@/lib/domain/sheet-files";
import { registerReplacement } from "./new/actions";
import type { Prepared } from "./new/prepare";
import { uploadPrepared } from "./new/storage";

type Attempt = {
  id: string;
  filename: string;
  data: Prepared;
  version: number;
};
export function Reupload({
  id,
  version,
  disabled = false,
}: {
  id: string;
  version: number;
  disabled?: boolean;
}) {
  const { orgId, maxMb, watch } = useSheetActivity();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [duplicate, setDuplicate] = useState("");
  async function replace(file?: File) {
    if (busy || disabled) return;
    setBusy(true);
    setMessage("Preparando archivo…");
    const allowDuplicate = !file && !!duplicate;
    setDuplicate("");
    try {
      let current = attempt;
      if (file) {
        setAttempt(null);
        const { prepare } = await import("./new/prepare");
        current = {
          id: crypto.randomUUID(),
          filename: file.name,
          data: await prepare(file, maxMb),
          version,
        };
        setAttempt(current);
      }
      if (!current) return;
      const { id: next, filename, data, version: seen } = current;
      const receipt = await retryUpload(
        async () => {
          await uploadPrepared(orgId, next, data, (p) =>
            setMessage("Subiendo · " + p + " %")
          );
          const result = await registerReplacement({
            previous: id,
            version: seen,
            id: next,
            filename,
            mime: data.mime,
            size: data.body.size,
            hash: data.hash,
            allowDuplicate,
          });
          if (!result.ok)
            throw new UploadError(result.error.message, result.error.retryable);
          return result.data;
        },
        (n) => setMessage("Reintentando la subida · " + n + " de 3")
      );
      if (receipt.duplicate) {
        setDuplicate(receipt.id);
        setMessage(
          "Este archivo ya existe en otra hoja. La anterior sigue disponible."
        );
        return;
      }
      setAttempt(null);
      setMessage("Hoja nueva guardada. Solicitando lectura…");
      const response = await fetch("/api/sheets/" + next + "/process", {
        method: "POST",
        redirect: "error",
      }).catch(() => null);
      if (response?.ok || response?.status === 409) {
        watch([next]);
        router.replace("/sheets?tab=all");
      } else router.replace("/sheets/" + next);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof UploadError ||
          (file && error instanceof Error && error.name === "Error")
          ? error.message
          : "No se completó la subida. Comprueba la conexión y reintenta."
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-1 text-sm">
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        aria-label="Archivo de reemplazo"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void replace(file);
        }}
      />
      <Button
        size="sm"
        variant="outline"
        loading={busy}
        disabled={disabled || busy}
        onClick={() => input.current?.click()}
      >
        Volver a subir
      </Button>
      <p className="text-xs text-foreground-muted">
        Al elegir un archivo, se descartará esta hoja solo cuando se guarde la
        nueva.
      </p>
      {message && <p role="status">{message}</p>}
      {duplicate && (
        <Link href={"/sheets/" + duplicate} className="block py-2 text-primary">
          Ver hoja existente
        </Link>
      )}
      {attempt && !busy && (
        <Button size="sm" disabled={disabled} onClick={() => void replace()}>
          {duplicate ? "Reemplazar de todos modos" : "Reintentar subida"}
        </Button>
      )}
    </div>
  );
}
