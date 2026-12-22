import {
  measure,
  metrics,
  sumCounts,
  type Counts,
  type Difference,
} from "../src/lib/domain/extraction-metrics";

export type Evaluation = ReturnType<typeof measure> & {
  name: string;
  legible: boolean | undefined;
  error?: string;
};
const pct = (value: number | null) =>
  value === null ? "—" : (value * 100).toFixed(1).replace(".", ",") + " %";

function escapeCell(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\|\[\]*_`]/g, "\\$&")
    .replace(/[\n\r]+/g, " ");
}
function line(item: Difference["read"]) {
  if (!item) return "—";
  const raw =
    item.quantity_text !== undefined &&
    item.quantity_text !== String(item.quantity)
      ? " (texto «" + item.quantity_text + "»)"
      : "";
  return escapeCell(
    item.description +
      " · " +
      (item.quantity ?? "sin cantidad") +
      raw +
      " · " +
      (item.unit ?? "sin unidad")
  );
}
function row(title: string, counts: Counts, legible = "—") {
  const scores = metrics(counts);
  return (
    "| " +
    [
      title,
      legible,
      counts.expected,
      counts.read,
      counts.found,
      pct(scores.recall),
      pct(scores.precision),
      pct(scores.quantity),
      pct(scores.description),
    ].join(" | ") +
    " |"
  );
}
export function report(
  sheets: Evaluation[],
  info: { now: string; mode: string; model: string }
) {
  const readable = sheets.filter((s) => s.legible === true);
  const errors = sheets.filter((s) => s.error);
  const output = [
    "# Evaluación de extracción",
    "",
    "**" + info.mode + "** · " + escapeCell(info.model) + " · " + info.now,
    "",
    "Informe privado. Incluye texto de las hojas. No subir a Git.",
    "",
    errors.length
      ? "**Ejecución incompleta.** " +
        errors.length +
        " hojas sin lectura cuentan como cero líneas encontradas. No usar para decidir la viabilidad."
      : "Se procesaron " + sheets.length + " hojas.",
    "",
    "| Hoja | Legible | Reales | Leídas | Encontradas | Recall | Precisión | Cantidad | Descripción |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...sheets.map((s) =>
      row(
        escapeCell(s.name),
        s.counts,
        s.legible === undefined ? "Sin evaluar" : s.legible ? "Sí" : "No"
      )
    ),
    row("**Total**", sumCounts(sheets.map((s) => s.counts))),
    row(
      "**Solo legibles (" + readable.length + ")**",
      sumCounts(readable.map((s) => s.counts))
    ),
    "",
    "Totales ponderados por líneas. Cantidad y descripción se miden sobre las líneas encontradas. El guion indica que no hay denominador.",
    "",
    "Propuesta pendiente de aprobación para hojas reales legibles. Recall y exactitud de cantidad de al menos 90 % cada uno.",
    "",
    "Identificación de material pendiente de integrar el catálogo local y los códigos de referencia.",
    "",
    "## Diferencias por hoja",
  ];
  for (const sheet of sheets) {
    output.push("", "### " + escapeCell(sheet.name), "");
    if (sheet.error) output.push("Sin lectura · " + sheet.error, "");
    if (!sheet.differences.length) {
      if (!sheet.error) output.push("Sin diferencias.");
      continue;
    }
    output.push("| Diferencia | Esperado | Leído |", "| --- | --- | --- |");
    for (const diff of sheet.differences)
      output.push(
        "| " +
          diff.reason +
          " | " +
          line(diff.expected) +
          " | " +
          line(diff.read) +
          " |"
      );
  }
  return output.join("\n") + "\n";
}
