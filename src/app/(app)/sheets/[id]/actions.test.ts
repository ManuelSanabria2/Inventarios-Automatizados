import { beforeEach, expect, it, vi } from "vitest";
import { recommendedSettings } from "@/lib/settings-schema";
import { saveReview } from "./review/actions";
import { reviewSignature } from "@/lib/domain/review";
import { confirmSheet, voidSheet, getSheetReview } from "./actions";

const { rpc, requireUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("@/lib/org-settings", () => ({
  getOrgSettings: async () => recommendedSettings,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
}));

const orgId = crypto.randomUUID();
const id = crypto.randomUUID();
const technician = { id: crypto.randomUUID(), full_name: "Luz López" };
const installation = { id: crypto.randomUUID(), name: "Casa", code: "A-1" };
const material = {
  id: crypto.randomUUID(),
  name: "Codo",
  code: "C1",
  unit: "und",
  category: null,
  is_active: true,
  max_reasonable_qty: null,
  balance: 3,
  history: [1, 1, 1, 1, 1],
};
const sheet = {
  id,
  org_id: orgId,
  technician_id: technician.id,
  installation_id: installation.id,
  status: "ready_for_review",
  file_hash: "a".repeat(64),
  sheet_date: "2026-12-12",
  original_filename: "prueba.pdf",
  storage_path: orgId + "/" + id + "/original.pdf",
  mime_type: "application/pdf",
  notes: null,
  quality_notes: null,
  validation_snapshot: null,
  header_extracted: { technician_name: "Luz", installation_reference: "A-1" },
};
const line = {
  id: crypto.randomUUID(),
  org_id: orgId,
  sheet_id: id,
  line_no: 1,
  page: 1,
  raw_text: "Codo",
  raw_quantity_text: "4",
  raw_unit: "und",
  material_id: material.id,
  quantity: 4,
  unit: "und",
  model_confidence: 1,
  legibility: "clear",
  match_score: 1,
  match_method: "name",
  candidates: [],
  flags: [],
  status: "ok",
  user_edited: false,
  updated_at: "2026-12-12T12:00:00Z",
};
const context = {
  sheet,
  technician,
  installation,
  lines: [line],
  settings: recommendedSettings,
  materials: [material],
  rules: [],
  existingSheets: [
    { ...sheet, id: crypto.randomUUID(), material_ids: [material.id] },
  ],
};
beforeEach(() => {
  vi.clearAllMocks();
  requireUser.mockResolvedValue({ orgId });
  rpc.mockResolvedValue({ data: context, error: null });
});

it("carga la revisión con el usuario autenticado y solo devuelve los datos de pantalla", async () => {
  const result = await getSheetReview(id);
  expect(requireUser).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledExactlyOnceWith("sheet_review_context", {
    p_id: id,
  });
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error.message);
  expect(result.data).toMatchObject({
    sheet,
    technician,
    installation,
    lines: [line],
    materials: [{ id: material.id, balance: 3 }],
  });
  expect(result.data.validations.lineFlags.map((f) => f.code)).toEqual([
    "EXCEEDS_TECHNICIAN_STOCK",
    "QUANTITY_OUTLIER",
  ]);
  expect(result.data.validations.sheetAlerts[0]?.code).toBe("DUPLICATE_SHEET");
  expect(result.data).not.toHaveProperty("existingSheets");
  expect(result.data.materials[0]).not.toHaveProperty("history");
});
it("no consulta sin sesión", async () => {
  requireUser.mockRejectedValueOnce(new Error("LOGIN"));
  await expect(getSheetReview(id)).rejects.toThrow("LOGIN");
  expect(rpc).not.toHaveBeenCalled();
});
it("valida el id antes de llamar a la RPC", async () => {
  expect(await getSheetReview("otro")).toMatchObject({
    ok: false,
    error: { code: "INVALID_ID" },
  });
  expect(rpc).not.toHaveBeenCalled();
});
it.each([
  null,
  { ...context, sheet: { ...sheet, org_id: crypto.randomUUID() } },
  { ...context, sheet: { ...sheet, id: crypto.randomUUID() } },
])("no distingue una hoja ajena de una inexistente %#", async (data) => {
  rpc.mockResolvedValueOnce({ data, error: null });
  expect(await getSheetReview(id)).toEqual({
    ok: false,
    error: { code: "NOT_FOUND", message: "No se encontró la hoja." },
  });
});
it.each([
  { ...context, materials: [] },
  { ...context, lines: [{ ...line, org_id: crypto.randomUUID() }] },
  { ...context, settings: {} },
  { ...context, lines: null },
])("falla ante datos incompletos o mezclados %#", async (data) => {
  rpc.mockResolvedValueOnce({ data, error: null });
  expect(await getSheetReview(id)).toMatchObject({
    ok: false,
    error: { code: "REVIEW_FAILED" },
  });
});
it("no transmite errores internos", async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { message: "Privado" } });
  const result = await getSheetReview(id);
  expect(result).toMatchObject({ ok: false, error: { code: "REVIEW_FAILED" } });
  expect(JSON.stringify(result)).not.toContain("Privado");
});

const options = { acknowledgedErrors: true, forceNegative: true };

it("exige reconocer errores aunque se solicite forzar el saldo", async () => {
  expect(
    await confirmSheet(id, { ...options, acknowledgedErrors: false })
  ).toMatchObject({ ok: false, code: "ACKNOWLEDGEMENT_REQUIRED" });
  expect(rpc).toHaveBeenCalledOnce();
});
it("reconocer los errores no autoriza el saldo negativo", async () => {
  expect(
    await confirmSheet(id, { ...options, forceNegative: false })
  ).toMatchObject({ ok: false, code: "INSUFFICIENT_TECHNICIAN_STOCK" });
  expect(rpc).toHaveBeenCalledOnce();
});
it("recalcula con el saldo actual y rechaza el reconocimiento anterior", async () => {
  const review = await getSheetReview(id);
  if (!review.ok) throw new Error(review.error.message);
  rpc.mockResolvedValueOnce({
    data: { ...context, materials: [{ ...material, balance: 1 }] },
  });
  expect(
    await confirmSheet(id, {
      ...options,
      signature: reviewSignature(review.data.validations),
    })
  ).toMatchObject({ ok: false, code: "REVIEW_CONFLICT" });
  expect(rpc).toHaveBeenCalledTimes(2);
});
it("confirma solo la versión guardada y descarta líneas y alertas enviadas por el navegador", async () => {
  expect(await confirmSheet(id, { ...options, version: 1 })).toMatchObject({
    ok: false,
    conflict: true,
  });
  const forged = {
    ...options,
    shortages: [],
    lines: [{ quantity: 99 }],
    alerts: [],
  };
  expect(await confirmSheet(id, forged)).toEqual({ ok: true });
  expect(rpc).toHaveBeenLastCalledWith("confirm_sheet", {
    p_sheet_id: id,
    p_force_negative: true,
    p_lines: [
      { line_id: line.id, material_id: material.id, quantity: 4, unit: "und" },
    ],
    p_validation_snapshot: expect.objectContaining({
      acknowledgedErrors: true,
      requiresAcknowledgement: true,
      reviewVersion: 0,
      shortages: [{ material_id: material.id, required: 4, available: 3 }],
      alerts: expect.arrayContaining([
        expect.objectContaining({ code: "EXCEEDS_TECHNICIAN_STOCK" }),
      ]),
    }),
  });
});
it("aprende solo correcciones manuales distintas a la primera sugerencia y normaliza el texto", async () => {
  const manual = {
    ...line,
    quantity: 1,
    user_edited: true,
    match_method: "manual",
    raw_text: '  CÓDO 1/2"  ',
    candidates: [{ materialId: crypto.randomUUID() }],
  };
  const lines = [
    manual,
    {
      ...manual,
      id: crypto.randomUUID(),
      line_no: 2,
      candidates: [{ materialId: material.id }],
    },
    { ...manual, id: crypto.randomUUID(), line_no: 3, match_method: "code" },
    { ...manual, id: crypto.randomUUID(), line_no: 4, status: "removed" },
  ];
  rpc.mockResolvedValueOnce({ data: { ...context, lines } });
  expect(await confirmSheet(id, options)).toEqual({ ok: true });
  expect(rpc).toHaveBeenLastCalledWith(
    "confirm_sheet",
    expect.objectContaining({
      p_force_negative: false,
      p_lines: lines.slice(0, 3).map((l, i) => ({
        line_id: l.id,
        material_id: material.id,
        quantity: 1,
        unit: "und",
        ...(i === 0 ? { learned_text: "codo 1/2 in" } : {}),
      })),
    })
  );
});
it.each([
  ["confirmed", "SHEET_ALREADY_CONFIRMED"],
  ["voided", "SHEET_NOT_CONFIRMABLE"],
  ["discarded", "SHEET_NOT_CONFIRMABLE"],
])("rechaza %s sin escribir", async (status, code) => {
  rpc.mockResolvedValueOnce({
    data: { ...context, sheet: { ...sheet, status } },
  });
  expect(await confirmSheet(id, options)).toMatchObject({ ok: false, code });
  expect(rpc).toHaveBeenCalledOnce();
});
it.each(["SHEET_ALREADY_CONFIRMED", "INSUFFICIENT_TECHNICIAN_STOCK"])(
  "traduce %s si cambia durante el bloqueo",
  async (code) => {
    rpc
      .mockResolvedValueOnce({ data: context })
      .mockResolvedValueOnce({ error: { message: code } });
    expect(await confirmSheet(id, options)).toMatchObject({ ok: false, code });
  }
);
it("rechaza la anulación sin motivo y recorta los espacios", async () => {
  expect(await voidSheet(id, "  ")).toMatchObject({
    ok: false,
    code: "REASON_REQUIRED",
  });
  expect(rpc).not.toHaveBeenCalled();
  expect(await voidSheet(id, "  Duplicada  ")).toEqual({ ok: true });
  expect(rpc).toHaveBeenCalledWith("void_sheet", {
    p_sheet_id: id,
    p_reason: "Duplicada",
  });
});
it("un borrador nulo no equivale a descartar la hoja", async () => {
  expect(
    await saveReview({
      mode: "save",
      id,
      version: 0,
      request: crypto.randomUUID(),
      draft: null,
    })
  ).toMatchObject({ ok: false });
  expect(rpc).not.toHaveBeenCalled();
});
it("preserva un decimal incompleto como borrador e ignora cantidades inyectadas", async () => {
  const request = crypto.randomUUID();
  rpc.mockResolvedValueOnce({ data: 1 });
  expect(
    await saveReview({
      mode: "save",
      id,
      version: 0,
      request,
      draft: {
        ...sheet,
        lines: [
          {
            ...line,
            amount: "1,",
            removed: false,
            reviewed: false,
            quantity: 999,
          },
        ],
      },
    })
  ).toEqual({ ok: true, version: 1 });
  expect(rpc).toHaveBeenCalledWith(
    "save_sheet_review",
    expect.objectContaining({
      p_discard: false,
      p_draft: expect.objectContaining({
        lines: [expect.objectContaining({ quantity: null, amount: "1," })],
      }),
    })
  );
});
