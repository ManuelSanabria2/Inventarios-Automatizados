"use client";
import { useState } from "react";
import { Button, Dialog, Input, Textarea } from "@/components/ui";
import { voidSheet } from "./actions";

export function VoidSheet({
  id,
  filename,
  technician,
}: {
  id: string;
  filename: string;
  technician: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [word, setWord] = useState("");
  const [error, setError] = useState("");
  const valid = reason.trim().length > 0 && word.trim() === "ANULAR";
  function toggle(next: boolean) {
    if (busy) return;
    setOpen(next);
    setWord("");
    setError("");
  }
  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await voidSheet(id, reason);
      if (result.ok) {
        window.location.replace("/sheets/" + id);
        return;
      }
      setError(result.error);
    } catch {
      setError(
        "No se recibió respuesta. Recarga la hoja para comprobar su estado."
      );
    }
    setBusy(false);
  }
  return (
    <>
      <Button
        variant="outline"
        className="w-full text-error"
        onClick={() => toggle(true)}
      >
        Anular hoja
      </Button>
      <Dialog
        open={open}
        onOpenChange={toggle}
        title="¿Anular esta hoja?"
        description={
          "Se devolverá todo el consumo de " +
          filename +
          " a la bodega de " +
          technician +
          ". La hoja quedará cerrada. Para corregirla tendrás que subirla de nuevo."
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => toggle(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={!valid || busy}
              loading={busy}
              loadingText="Anulando…"
              onClick={() => void submit()}
            >
              Sí, anular
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Textarea
            label="Motivo de anulación"
            required
            disabled={busy}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Input
            label="Escribe ANULAR para confirmar"
            autoComplete="off"
            disabled={busy}
            value={word}
            onChange={(e) => setWord(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-error">
              {error}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
