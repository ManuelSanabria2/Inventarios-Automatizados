import type { OrgSettings } from "../settings-schema";
import { normalizeText } from "./normalize";

type Thresholds = Pick<
  OrgSettings,
  "match_auto_threshold" | "match_review_threshold"
>;
export type CodeMaterial = {
  id: string;
  code: string;
  name: string;
  unit: string;
  is_active: boolean;
};
export type DbCandidate = {
  material_id: string;
  code: string;
  name: string;
  unit: string;
  matched_on: "name" | "alias";
  score: number;
  is_active?: boolean;
  exact_alias?: boolean;
};
export type MatchMethod = "code" | "alias" | "name" | "similarity";
type Candidate = {
  materialId: string;
  code: string;
  name: string;
  unit: string;
  score: number;
  method: MatchMethod;
  matchedOn: "code" | "name" | "alias";
  flags: "DIMENSION_MISMATCH"[];
};
export type Resolution = {
  materialId: string | null;
  score: number;
  method: MatchMethod | null;
  status: "ok" | "needs_review" | "unmatched";
  candidates: Candidate[];
  flags: "DIMENSION_MISMATCH"[];
};

const units: Record<string, string> = {
  m: "m",
  mt: "m",
  mts: "m",
  metro: "m",
  metros: "m",
  mm: "mm",
  milimetro: "mm",
  milimetros: "mm",
  cm: "cm",
  centimetro: "cm",
  centimetros: "cm",
  in: "in",
  pulg: "in",
  plg: "in",
  pulgada: "in",
  pulgadas: "in",
};
const measure =
  /(?<!\p{N})([0-9]+(?:\/[0-9]+|\.[0-9]+)?)(?:\s*(milimetros?|centimetros?|metros?|pulgadas?|pulg|plg|in|mm|cm|mts?|m))?(?![\p{L}\p{N}])/gu;

function canonicalNumber(value: string) {
  const [whole, decimal] = value.split(".");
  const fraction = decimal?.replace(/0+$/, "");
  return whole!.replace(/^0+(?=\d)/, "") + (fraction ? "." + fraction : "");
}

export function extractMeasures(text: string): Set<string> {
  const clean = normalizeText(
    text.replace(/(\d),(?=\d)/g, "$1.").replace(/[Øø⌀]/g, " ")
  )
    .replace(/(\d|mm|cm|in|m)\s*x\s*(?=\d)/g, "$1 ")
    .replace(/\bo(?=\d)/g, " ")
    .replace(/(\d)\s*\/\s*(?=\d)/g, "$1/");
  const result = new Set<string>();
  for (const match of clean.matchAll(measure)) {
    const [, number, unit] = match;
    // PVC20mm y T1/2 contienen calibres. ABC123 puede ser solo un código.
    if (
      !unit &&
      !number!.includes("/") &&
      /\p{L}/u.test(clean[match.index - 1] ?? "")
    )
      continue;
    const suffix = unit ? (units[unit] ?? "") : "";
    // En el catálogo de plomería, 1/2 y 1/2 pulgadas son el mismo calibre.
    const fraction = number!.includes("/");
    result.add(
      number!.split("/").map(canonicalNumber).join("/") +
        (fraction && suffix === "in" ? "" : suffix)
    );
  }
  return new Set([...result].sort());
}

type Measures = string | ReadonlySet<string> | readonly string[];
function asSet(value: Measures) {
  return typeof value === "string" ? extractMeasures(value) : new Set(value);
}
export function compareMeasures(
  a: Measures,
  b: Measures
): "equal" | "different" | "unknown" {
  const left = asSet(a),
    right = asSet(b);
  if (!left.size || !right.size) return "unknown";
  return left.size === right.size &&
    [...left].every((token) => right.has(token))
    ? "equal"
    : "different";
}

// Conservar separadores internos de códigos antes de normalizar el texto libre.
const codePattern = /[\p{L}\p{N}]+(?:[-_./+][\p{L}\p{N}]+)*/gu;
export function codeTokens(text: string) {
  return text.match(codePattern) ?? [];
}

function priority(method: MatchMethod) {
  return method === "code" ? 2 : method === "similarity" ? 0 : 1;
}
const order = (a: Candidate, b: Candidate) =>
  priority(b.method) - priority(a.method) ||
  b.score - a.score ||
  (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);

export function lineMeasures(
  rawText: string,
  isCode: (text: string) => boolean
) {
  // Quitar únicamente códigos identificados, para que MAT-425 no añada el calibre 425.
  return extractMeasures(
    rawText.replace(codePattern, (token) =>
      isCode(token) &&
      /^[\p{L}\d]+(?:[-_][\p{L}\d]+)*[-_]\d+$/u.test(token) &&
      /\p{L}/u.test(token) &&
      !/\d(?:mm|cm|in|mts?|pulg|x\d)/i.test(token)
        ? " "
        : token
    )
  );
}

export function resolveLine(
  rawText: string,
  candidatesFromDb: readonly DbCandidate[],
  materialsByCode: ReadonlyMap<string, CodeMaterial>,
  settings: Thresholds,
  legibility?: "clear" | "partial" | "illegible" | null
): Resolution {
  const empty: Resolution = {
    materialId: null,
    score: 0,
    method: null,
    status: "unmatched",
    candidates: [],
    flags: [],
  };
  const text = normalizeText(rawText);
  if (
    !/[\p{L}\p{N}]/u.test(text) ||
    /^(?:ilegible|inlegible|no legible|no se lee|sin lectura)$/.test(text)
  )
    return empty;
  const byId = new Map<string, Candidate>();
  const tokens = codeTokens(rawText);
  const dimensions = lineMeasures(
    rawText,
    (token) => materialsByCode.get(token)?.is_active === true
  );
  function add(
    material: CodeMaterial,
    method: MatchMethod,
    score: number,
    matchedOn: Candidate["matchedOn"]
  ) {
    if (
      !material.is_active ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 1
    )
      return;
    const mismatch = compareMeasures(dimensions, material.name) === "different";
    const next: Candidate = {
      materialId: material.id,
      code: material.code,
      name: material.name,
      unit: material.unit,
      method,
      matchedOn,
      score: mismatch ? Math.min(score, 0.6) : score,
      flags: mismatch ? ["DIMENSION_MISMATCH"] : [],
    };
    const old = byId.get(material.id);
    if (!old || order(next, old) < 0) byId.set(material.id, next);
  }
  for (const token of tokens) {
    const material = materialsByCode.get(token);
    if (material && material.code === token) add(material, "code", 1, "code");
  }
  for (const hit of candidatesFromDb) {
    if (hit.is_active === false) continue;
    const known = materialsByCode.get(hit.code);
    if (known && (!known.is_active || known.id !== hit.material_id)) continue;
    const material = known ?? {
      id: hit.material_id,
      code: hit.code,
      name: hit.name,
      unit: hit.unit,
      is_active: true,
    };
    const nameMatch = text === normalizeText(material.name);
    // La RPC de la hoja verifica igualdad literal del alias incluso si pg_trgm
    // devuelve 1 para dos cadenas que solo difieren en puntuación.
    const aliasMatch =
      hit.exact_alias ?? (hit.matched_on === "alias" && hit.score === 1);
    if (nameMatch) add(material, "name", 1, "name");
    else if (aliasMatch) add(material, "alias", 1, "alias");
    else add(material, "similarity", hit.score, hit.matched_on);
  }
  const candidates = [...byId.values()].sort(order).slice(0, 3);
  const [best, runnerUp] = candidates;
  if (!best) return empty;
  const tied =
    runnerUp &&
    best.score === runnerUp.score &&
    priority(best.method) === priority(runnerUp.method);
  const auto =
    best.score >= settings.match_auto_threshold &&
    !tied &&
    !best.flags.length &&
    legibility !== "illegible";
  return {
    materialId: auto ? best.materialId : null,
    score: best.score,
    method: best.method,
    candidates,
    flags: best.flags,
    status: auto
      ? "ok"
      : best.score >= settings.match_review_threshold
        ? "needs_review"
        : "unmatched",
  };
}
