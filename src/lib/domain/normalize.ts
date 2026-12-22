import { unaccentGroups } from "./unaccent-data";

const replacements = new Map<string, string>();
for (const [replacement, characters] of Object.entries(unaccentGroups))
  for (const character of characters) replacements.set(character, replacement);

// Misma secuencia que public.normalize_text. El guion bajo sí es parte de
// la palabra al reconocer pulg, pero se elimina en el paso siguiente.
export function normalizeText(input: string): string;
export function normalizeText(input: null): null;
export function normalizeText(input: string | null): string | null;
export function normalizeText(input: string | null) {
  if (input === null) return null;
  let text = "";
  for (const character of input)
    text += replacements.get(character) ?? character;
  return text
    .toLowerCase()
    .replace(/"|(?<![\p{L}\p{N}_])pulg(?:adas)?(?![\p{L}\p{N}_])/gu, " in ")
    .replace(/[^\p{L}\p{N}/.]+/gu, " ")
    .trim();
}
