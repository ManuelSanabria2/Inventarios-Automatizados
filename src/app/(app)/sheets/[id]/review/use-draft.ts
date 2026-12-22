"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Draft } from "@/lib/domain/review";
import { saveReview } from "./actions";

export function useDraft(id: string, initial: Draft, initialVersion: number) {
  const [reassigned, setReassigned] = useState(new Set<string>());
  const [draft, setDraft] = useState(initial);
  const [version, setVersion] = useState(initialVersion);
  const [status, setStatus] = useState<
    "saved" | "saving" | "failed" | "conflict"
  >("saved");
  const [error, setError] = useState("");
  const queue = useRef({
    version: initialVersion,
    latest: initial,
    saved: initial,
    busy: false,
    conflict: false,
    attempt: null as null | { draft: Draft; request: string; version: number },
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const flush = useCallback(
    async function flush() {
      const q = queue.current;
      clearTimeout(q.timer);
      if (q.busy || q.conflict || q.saved === q.latest) return;
      q.busy = true;
      setStatus("saving");
      try {
        // Si se perdió la respuesta, consultar la misma escritura antes de guardar otra.
        while (q.saved !== q.latest) {
          const attempt = q.attempt ?? {
            draft: q.latest,
            request: crypto.randomUUID(),
            version: q.version,
          };
          q.attempt = attempt;
          const result = await saveReview({ id, mode: "save", ...attempt });
          if (!result.ok) {
            // Volver a enviar una versión rechazada al ocultar la pestaña nunca la puede guardar.
            q.conflict = result.conflict;
            if (!result.uncertain) q.attempt = null;
            if (
              !result.conflict &&
              q.latest !== attempt.draft &&
              !result.uncertain
            )
              continue;
            setError(result.error);
            setStatus(result.conflict ? "conflict" : "failed");
            return;
          }
          q.attempt = null;
          // Una reasignación guardada elimina el puntaje de la IA incluso si se vuelve al material inicial.
          const changed = attempt.draft.lines.filter(
            (l, i) => q.saved.lines[i]?.material_id !== l.material_id
          );
          if (changed.length)
            setReassigned(
              (prev) => new Set([...prev, ...changed.map((l) => l.id)])
            );
          q.saved = attempt.draft;
          q.version = result.version;
          setVersion(result.version);
        }
        setStatus("saved");
      } catch {
        setStatus("failed");
        setError("No se pudo guardar. Comprueba tu conexión.");
      } finally {
        q.busy = false;
      }
    },
    [id]
  );
  function change(next: Draft) {
    const q = queue.current;
    q.latest = next;
    setDraft(next);
    clearTimeout(q.timer);
    if (status === "conflict") return;
    setStatus("saving");
    q.timer = setTimeout(() => void flush(), 800);
  }
  useEffect(() => {
    const q = queue.current;
    function warn(event: BeforeUnloadEvent) {
      if (q.latest !== q.saved) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    function onHidden() {
      if (document.hidden) void flush();
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", onHidden);
      clearTimeout(q.timer);
      if (q.saved !== q.latest) void flush();
    };
  }, [flush]);
  return { draft, version, reassigned, change, status, error, retry: flush };
}
