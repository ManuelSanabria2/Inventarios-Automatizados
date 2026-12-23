import { expect, it } from "vitest";
import { draftLine, validationLine, canSubmit, type EditLine } from "./review";

const edit: EditLine = {
  id: "1",
  material_id: "T01",
  unit: "und",
  amount: "1,25",
  removed: false,
  reviewed: true,
};
const original = {
  ...validationLine(edit, undefined, 1),
  raw_text: "T de gas",
  flags: ["DIMENSION_MISMATCH"],
  match_score: 0.6,
};
it("conserva el borrador escrito aunque la cantidad todavía esté incompleta", () => {
  const line = { ...original, reviewed: true, draft_quantity: null };
  expect(draftLine(line)).toEqual(edit);
  expect(draftLine({ ...line, quantity: null }).amount).toBe("");
  expect(
    draftLine({ ...line, draft_quantity: "3,", status: "removed" })
  ).toMatchObject({ amount: "3,", removed: true });
});
it("solo elimina la sugerencia anterior al cambiar el material o elegirlo a mano", () => {
  expect(validationLine(edit, original, 1)).toEqual(original);
  for (const line of [
    validationLine({ ...edit, material_id: "M01" }, original, 1),
    validationLine(edit, original, 1, true),
  ])
    expect(line).toMatchObject({
      raw_text: "T de gas",
      flags: [],
      match_score: null,
    });
});
it("ignora las líneas eliminadas y exige al menos una válida con material activo", () => {
  const active = new Set(["T01"]);
  const missing = validationLine(
    { ...edit, material_id: null, amount: "" },
    undefined,
    2
  );
  const removed = validationLine({ ...edit, removed: true }, undefined, 3);
  expect(canSubmit([removed], active)).toBe(false);
  expect(canSubmit([original, removed], active)).toBe(true);
  expect(canSubmit([original, missing], active)).toBe(false);
  expect(canSubmit([original], new Set())).toBe(false);
  expect(canSubmit([{ ...original, quantity: 0 }], active)).toBe(false);
});
