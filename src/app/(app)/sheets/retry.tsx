"use client";
import { useSheetActivity } from "@/components/domain/sheet-activity";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";

export function RetryReading({
  id,
  uploaded,
}: {
  id: string;
  uploaded: boolean;
}) {
  const router = useRouter();
  const { watch } = useSheetActivity();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState("");
  function retry() {
    setNotice("");
    startTransition(async () => {
      try {
        const response = await fetch("/api/sheets/" + id + "/process", {
          method: "POST",
          redirect: "error",
        });
        if (response.status === 429) {
          setNotice("Espera un minuto para volver a solicitar la lectura.");
          return;
        }
        if (!response.ok && response.status !== 409) throw new Error();
        watch([id]);
        startTransition(() => router.refresh());
      } catch {
        setNotice(
          "No se pudo solicitar la lectura. Revisa tu conexión y vuelve a intentarlo."
        );
      }
    });
  }
  return (
    <div className="space-y-1">
      <Button
        variant="outline"
        size="sm"
        onClick={retry}
        loading={pending}
        loadingText="Solicitando…"
      >
        {uploaded ? "Iniciar lectura" : "Reintentar"}
      </Button>
      {notice && (
        <p role="alert" className="text-sm text-error">
          {notice}
        </p>
      )}
    </div>
  );
}
