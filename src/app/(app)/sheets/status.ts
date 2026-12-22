export function isStuck(
  status: string,
  started: string | null,
  created: string,
  now = Date.now()
) {
  return (
    status === "processing" && now - Date.parse(started ?? created) > 5 * 60_000
  );
}

const states: Record<string, string> = {
  uploaded: "Subida",
  processing: "Procesando",
  failed: "Con error",
  ready_for_review: "Por revisar",
  confirmed: "Confirmada",
  voided: "Anulada",
  discarded: "Descartada",
};
export function statusLabel(status: string, requested: string | null) {
  return status === "uploaded" && requested
    ? "En cola"
    : (states[status] ?? "Sin estado");
}

export const noItems =
  "No se encontraron ítems; revisa la foto o agrégalos a mano";
export const illegible =
  "La imagen es ilegible. Sube una foto más clara o corrige los ítems a mano.";
export function qualityHint(notes: unknown) {
  if (!notes || typeof notes !== "object") return "";
  const issues = [];
  if ("blurry" in notes && notes.blurry === true) issues.push("borrosa");
  if ("cropped" in notes && notes.cropped === true) issues.push("recortada");
  if ("rotated" in notes && notes.rotated === true) issues.push("rotada");
  return issues.length
    ? "La foto parece " +
        new Intl.ListFormat("es").format(issues) +
        ". Revisa con más cuidado o vuelve a subirla."
    : "";
}
