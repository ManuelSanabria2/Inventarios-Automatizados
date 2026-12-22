import { z } from "zod";

const referenceLine = z.object({
  description: z.string().trim().min(1),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
});
export const referenceSchema = z.object({
  header: z.record(z.string(), z.unknown()),
  legible: z.boolean().optional(),
  lines: z.array(referenceLine),
});
export type Reference = z.infer<typeof referenceSchema>;
type Line = z.infer<typeof referenceLine> & { quantity_text?: string };
export type Difference = {
  reason: string;
  expected?: Line;
  read?: Line;
};

// Réplica local de normalize_text para el vocabulario del catálogo en español.
export function normalizeText(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/ß/g, "ss")
    .replace(/[“”″"]/g, " in ")
    .replace(/\bpulg(?:adas)?\b/g, " in ")
    .replace(/[^\p{L}\p{N}/.]+/gu, " ")
    .trim();
}

function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Evitar que «Codo 1/2» cuente como «Codo 3/4» por compartir casi todo el texto.
  if (
    a.match(/\d+(?:[./]\d+)*/g)?.join(" ") !==
    b.match(/\d+(?:[./]\d+)*/g)?.join(" ")
  )
    return 0;
  const size = Math.max(a.length, b.length);
  if (size > 512 || Math.min(a.length, b.length) < 0.8 * size) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return 1 - previous[b.length]! / size;
}

export function measure(expected: Line[], read: Line[]) {
  const counts = {
    expected: expected.length,
    read: read.length,
    found: 0,
    correctQuantity: 0,
    correctDescription: 0,
  };
  const differences: Difference[] = [];
  const candidates: { i: number; j: number; score: number }[] = [];
  const normalized = read.map((line) => normalizeText(line.description));
  expected.forEach((line, i) => {
    const name = normalizeText(line.description);
    normalized.forEach((other, j) => {
      const score = similarity(name, other);
      if (score >= 0.8) candidates.push({ i, j, score });
    });
  });
  // Primero las coincidencias exactas. En empates, conservar el orden de la hoja.
  // La cantidad nunca participa en la selección del par que luego se evalúa.
  const used = new Set<number>();
  const matches = new Map<number, number>();
  for (const { i, j } of candidates.sort((a, b) => b.score - a.score)) {
    if (matches.has(i) || used.has(j)) continue;
    matches.set(i, j);
    used.add(j);
  }
  expected.forEach((line, i) => {
    const j = matches.get(i);
    if (j === undefined) {
      differences.push({ reason: "Omitida", expected: line });
      return;
    }
    const other = read[j]!;
    counts.found++;
    const errors: string[] = [];
    if (normalizeText(line.description) === normalized[j])
      counts.correctDescription++;
    else errors.push("Descripción");
    if (
      line.quantity === other.quantity ||
      (line.quantity !== null &&
        other.quantity !== null &&
        Math.abs(line.quantity - other.quantity) < 0.0005)
    )
      counts.correctQuantity++;
    else errors.push("Cantidad");
    if (normalizeText(line.unit ?? "") !== normalizeText(other.unit ?? ""))
      errors.push("Unidad");
    if (errors.length)
      differences.push({
        reason: errors.join(", "),
        expected: line,
        read: other,
      });
  });
  read.forEach((line, j) => {
    if (!used.has(j)) differences.push({ reason: "Extra", read: line });
  });
  return { counts, differences };
}

export type Counts = ReturnType<typeof measure>["counts"];
export function sumCounts(rows: Counts[]): Counts {
  return rows.reduce(
    (a, b) => ({
      expected: a.expected + b.expected,
      read: a.read + b.read,
      found: a.found + b.found,
      correctQuantity: a.correctQuantity + b.correctQuantity,
      correctDescription: a.correctDescription + b.correctDescription,
    }),
    {
      expected: 0,
      read: 0,
      found: 0,
      correctQuantity: 0,
      correctDescription: 0,
    }
  );
}
const ratio = (n: number, d: number) => (d ? n / d : null);
export function metrics(c: Counts) {
  return {
    recall: ratio(c.found, c.expected),
    precision: ratio(c.found, c.read),
    quantity: ratio(c.correctQuantity, c.found),
    description: ratio(c.correctDescription, c.found),
  };
}
