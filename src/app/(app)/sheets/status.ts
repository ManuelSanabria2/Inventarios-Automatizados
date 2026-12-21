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
