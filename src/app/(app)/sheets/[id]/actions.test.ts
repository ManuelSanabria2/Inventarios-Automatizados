import { beforeEach, expect, it, vi } from "vitest";
import { recommendedSettings } from "@/lib/settings-schema";
import { getSheetReview } from "./actions";

const { rpc, requireUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireUser: vi.fn(),
}));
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
